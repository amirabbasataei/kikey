/**
 * Checks tenant isolation (section 5.1 of PLAN.md) in the migrations, without a database. It reads
 * the SQL with PostgreSQL's own parser, so syntax errors are found as well.
 *
 * A statement that this file does not know is a problem. Whoever needs a new kind of statement
 * decides here whether it can weaken the isolation.
 */
import { isDeepStrictEqual } from 'node:util';
import {
  parse,
  parsePlPgSQL,
  type AlterTableCmd,
  type ColumnDef,
  type Constraint,
  type CreateFunctionStmt,
  type CreatePolicyStmt,
  type CreateStmt,
  type DropStmt,
  type GrantStmt,
  type Node,
  type RangeVar,
  type RoleSpec,
  type ViewStmt,
} from 'libpg-query';
import { readMigrations, type Migration } from '../apps/api/src/database/migrations.ts';

/** Tables without an owner company, from section 6 of PLAN.md. All others need `company_id`. */
const GLOBAL_TABLES = [
  'users',
  'sessions',
  'otp_codes',
  'plans',
  'official_holidays',
  'platform_admins',
  'platform_audit_log',
];

/** The company function may only be this one, because every policy depends on it. */
const COMPANY_FUNCTION = `
  create function current_company_id() returns uuid
    language sql stable
    return nullif(current_setting('app.company_id', true), '')::uuid`;

/** Roles that may have their own read policy. The API's role, kikey_app, must never get one. */
const ROLES_WITH_READ_POLICIES = ['kikey_owner', 'kikey_platform'];

/** TRUNCATE ignores row-level security, and the rest is of no use to the API. */
const GRANTABLE_ON_TABLES = ['select', 'insert', 'update', 'delete'];

export interface Column {
  readonly type: string;
  notNull: boolean;
}

interface ForeignKey {
  readonly name: string;
  readonly columns: readonly string[];
  readonly target: string;
  readonly targetColumns: readonly string[];
}

export interface Table {
  readonly file: string;
  readonly columns: Map<string, Column>;
  readonly policies: Map<string, CreatePolicyStmt>;
  foreignKeys: ForeignKey[];
  rowSecurity: boolean;
  forced: boolean;
}

export interface CheckResult {
  readonly tables: ReadonlyMap<string, Table>;
  readonly problems: readonly string[];
}

export async function checkMigrations(migrations: readonly Migration[]): Promise<CheckResult> {
  const schema = new Schema(await parseOne(COMPANY_FUNCTION));
  for (const { name, sql } of migrations) await schema.read(name, sql);
  for (const [name, table] of schema.tables) await schema.checkIsolation(name, table);
  return schema;
}

class Schema implements CheckResult {
  readonly tables = new Map<string, Table>();
  readonly problems: string[] = [];
  readonly #companyFunction: Node;
  #file = '';

  constructor(companyFunction: Node) {
    this.#companyFunction = companyFunction;
  }

  async read(file: string, sql: string): Promise<void> {
    this.#file = file;
    try {
      const { stmts = [] } = await parse(sql);
      for (const { stmt } of stmts) if (stmt) await this.#statement(stmt);
    } catch (error) {
      this.#problem(`cannot be read: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async checkIsolation(name: string, table: Table): Promise<void> {
    this.#file = table.file;
    if (GLOBAL_TABLES.includes(name)) {
      if (table.columns.has('company_id')) {
        this.#problem(`${name} is listed as a global table but has company_id`);
      }
      return;
    }

    const key = companyKey(name);
    const column = table.columns.get(key);
    if (!column) {
      this.#problem(`${name} has no ${key}, and is not listed as a global table`);
      return;
    }
    if (!column.notNull) this.#problem(`${name}.${key} must be not null`);
    if (!table.rowSecurity) this.#problem(`${name} does not enable row-level security`);
    if (!table.forced) this.#problem(`${name} does not force row-level security`);

    const expected = await parseOne(
      `create policy company_isolation on ${name}
         using (${key} = (select current_company_id()))
         with check (${key} = (select current_company_id()))`,
    );
    const isolation = table.policies.get('company_isolation');
    if (!isolation || !sameSql({ CreatePolicyStmt: isolation }, expected)) {
      this.#problem(`${name} needs the policy company_isolation exactly as in other tables`);
    }
    for (const [policyName, policy] of table.policies) {
      // PostgreSQL combines permissive policies with OR, so one more could open the table.
      if (policyName !== 'company_isolation' && policy.permissive && !isReadForOtherRoles(policy)) {
        this.#problem(
          `the policy ${policyName} on ${name} must be restrictive, or "for select" to ${ROLES_WITH_READ_POLICIES.join(' or ')}`,
        );
      }
    }

    if (
      name !== 'companies' &&
      !table.foreignKeys.some(({ target, columns }) => target === 'companies' && columns[0] === key)
    ) {
      this.#problem(`${name}.${key} needs a foreign key to companies`);
    }
    for (const { columns, target, targetColumns } of table.foreignKeys) {
      if (GLOBAL_TABLES.includes(target)) continue;
      const position = columns.indexOf(key);
      if (position === -1 || targetColumns[position] !== companyKey(target)) {
        this.#problem(
          `the foreign key from ${name} (${columns.join(', ')}) to ${target} must include the company on both sides`,
        );
      }
    }
  }

  #problem(message: string): void {
    this.problems.push(`${this.#file}: ${message}`);
  }

  async #statement(stmt: Node): Promise<void> {
    if ('CreateStmt' in stmt) this.#createTable(stmt.CreateStmt);
    else if ('AlterTableStmt' in stmt) {
      const { relation, cmds = [], objtype } = stmt.AlterTableStmt;
      const name = this.#tableName(relation);
      const table = this.tables.get(name);
      if (objtype !== 'OBJECT_TABLE' || !table) this.#problem(`alters the unknown table ${name}`);
      else {
        for (const cmd of cmds) {
          if ('AlterTableCmd' in cmd) this.#alterTable(name, table, cmd.AlterTableCmd);
        }
      }
    } else if ('CreatePolicyStmt' in stmt) {
      const policy = stmt.CreatePolicyStmt;
      const name = this.#tableName(policy.table);
      const table = this.tables.get(name);
      if (table) table.policies.set(policy.policy_name ?? '', policy);
      else this.#problem(`adds a policy to the unknown table ${name}`);
    } else if ('DropStmt' in stmt) this.#drop(stmt.DropStmt);
    else if ('GrantStmt' in stmt) this.#grant(stmt.GrantStmt);
    else if ('AlterDefaultPrivilegesStmt' in stmt) {
      if (stmt.AlterDefaultPrivilegesStmt.action?.is_grant) {
        this.#problem('default privileges may only be revoked. Grant each table by name.');
      }
    } else if ('CreateFunctionStmt' in stmt) await this.#createFunction(stmt);
    else if ('ViewStmt' in stmt) this.#createView(stmt.ViewStmt);
    else if ('IndexStmt' in stmt) {
      if (stmt.IndexStmt.concurrent) {
        this.#problem(
          'an index cannot be created concurrently, because migrations use transactions',
        );
      }
    } else if (!('CommentStmt' in stmt)) {
      this.#problem(`checkMigrations.ts does not know ${Object.keys(stmt).join()} yet`);
    }
  }

  #createTable(stmt: CreateStmt): void {
    const name = this.#tableName(stmt.relation);
    if (this.tables.has(name) || stmt.if_not_exists) {
      this.#problem(`${name} must be created once, without "if not exists"`);
    }
    if (stmt.inhRelations || stmt.partspec || stmt.ofTypename) {
      this.#problem(`${name} uses inheritance, partitions or a type, which policies do not follow`);
    }
    const table: Table = {
      file: this.#file,
      columns: new Map(),
      policies: new Map(),
      foreignKeys: [],
      rowSecurity: false,
      forced: false,
    };
    this.tables.set(name, table);
    for (const element of stmt.tableElts ?? []) {
      if ('ColumnDef' in element) this.#addColumn(name, table, element.ColumnDef);
      else if ('Constraint' in element) this.#addConstraint(name, table, element.Constraint);
      else this.#problem(`${name} contains the unknown element ${Object.keys(element).join()}`);
    }
  }

  #addColumn(tableName: string, table: Table, column: ColumnDef): void {
    const name = column.colname ?? '';
    table.columns.set(name, { type: strings(column.typeName?.names).at(-1) ?? '', notNull: false });
    for (const constraint of column.constraints ?? []) {
      if ('Constraint' in constraint) {
        this.#addConstraint(tableName, table, constraint.Constraint, name);
      }
    }
  }

  #addConstraint(tableName: string, table: Table, constraint: Constraint, column?: string): void {
    const own = (names: Node[] | undefined) => (column === undefined ? strings(names) : [column]);
    switch (constraint.contype) {
      case 'CONSTR_NOTNULL':
      case 'CONSTR_PRIMARY':
        for (const name of own(constraint.keys)) {
          const definition = table.columns.get(name);
          if (definition) definition.notNull = true;
        }
        break;
      case 'CONSTR_FOREIGN': {
        const columns = own(constraint.fk_attrs);
        const targetColumns = strings(constraint.pk_attrs);
        const target = this.#tableName(constraint.pktable);
        if (targetColumns.length === 0) {
          this.#problem(`the foreign key from ${tableName} to ${target} must name its columns`);
        }
        table.foreignKeys.push({
          name: constraint.conname ?? `${tableName}_${columns.join('_')}_fkey`,
          columns,
          target,
          targetColumns,
        });
        break;
      }
      default: // Checks, defaults, unique and exclusion constraints do not affect isolation.
    }
  }

  #alterTable(name: string, table: Table, cmd: AlterTableCmd): void {
    switch (cmd.subtype) {
      case 'AT_EnableRowSecurity':
      case 'AT_DisableRowSecurity':
        table.rowSecurity = cmd.subtype === 'AT_EnableRowSecurity';
        break;
      case 'AT_ForceRowSecurity':
      case 'AT_NoForceRowSecurity':
        table.forced = cmd.subtype === 'AT_ForceRowSecurity';
        break;
      case 'AT_AddColumn':
        if (cmd.def && 'ColumnDef' in cmd.def) this.#addColumn(name, table, cmd.def.ColumnDef);
        break;
      case 'AT_DropColumn': {
        const column = cmd.name ?? '';
        table.columns.delete(column);
        table.foreignKeys = table.foreignKeys.filter((key) => !key.columns.includes(column));
        break;
      }
      case 'AT_AddConstraint':
        if (cmd.def && 'Constraint' in cmd.def) {
          this.#addConstraint(name, table, cmd.def.Constraint);
        }
        break;
      case 'AT_DropConstraint':
        table.foreignKeys = table.foreignKeys.filter((key) => key.name !== cmd.name);
        break;
      case 'AT_SetNotNull':
      case 'AT_DropNotNull': {
        const column = table.columns.get(cmd.name ?? '');
        if (column) column.notNull = cmd.subtype === 'AT_SetNotNull';
        break;
      }
      case 'AT_ColumnDefault':
        break;
      default:
        this.#problem(`checkMigrations.ts does not know ${cmd.subtype ?? 'this change'} yet`);
    }
  }

  #drop(stmt: DropStmt): void {
    if (stmt.behavior === 'DROP_CASCADE') {
      this.#problem('"cascade" can remove policies unseen. Drop each object by name.');
    }
    for (const object of stmt.objects ?? []) {
      const names = 'List' in object ? strings(object.List.items) : [];
      const [tableName = '', policyName = ''] = names;
      if (stmt.removeType === 'OBJECT_TABLE') this.tables.delete(tableName);
      else if (stmt.removeType === 'OBJECT_POLICY') {
        this.tables.get(tableName)?.policies.delete(policyName);
      } else if (
        !['OBJECT_INDEX', 'OBJECT_VIEW', 'OBJECT_FUNCTION'].includes(stmt.removeType ?? '')
      ) {
        this.#problem(`checkMigrations.ts does not know how to drop ${stmt.removeType ?? ''} yet`);
      }
    }
  }

  #grant(stmt: GrantStmt): void {
    if (!stmt.is_grant) return; // Taking permissions away is always safe.

    const grantees = (stmt.grantees ?? []).map((node) => ('RoleSpec' in node ? node.RoleSpec : {}));
    if (!grantees.every((role) => role.roletype === 'ROLESPEC_CSTRING') || stmt.grant_option) {
      this.#problem('permissions go to roles by name, never to public or with grant option');
    }
    if (stmt.targtype !== 'ACL_TARGET_OBJECT') {
      this.#problem('permissions are granted for each object by name, never for a whole schema');
    }
    if (stmt.objtype === 'OBJECT_TABLE') {
      const privileges = (stmt.privileges ?? []).map((node) =>
        'AccessPriv' in node ? (node.AccessPriv.priv_name ?? '') : '',
      );
      if (
        privileges.length === 0 ||
        privileges.some((privilege) => !GRANTABLE_ON_TABLES.includes(privilege))
      ) {
        this.#problem(`only ${GRANTABLE_ON_TABLES.join(', ')} can be granted on a table`);
      }
    } else if (stmt.objtype !== 'OBJECT_FUNCTION') {
      this.#problem(`checkMigrations.ts does not know grants on ${stmt.objtype ?? ''} yet`);
    }
  }

  async #createFunction(node: { CreateFunctionStmt: CreateFunctionStmt }): Promise<void> {
    const stmt = node.CreateFunctionStmt;
    const name = strings(stmt.funcname).join('.');
    if (name === 'current_company_id' && !sameSql(node, this.#companyFunction)) {
      this.#problem('current_company_id must stay exactly as it was defined');
    }

    let language = '';
    let isSecurityDefiner = false;
    let searchPath: string[] = [];
    let body: string | undefined;
    for (const option of stmt.options ?? []) {
      if (!('DefElem' in option)) continue;
      const { defname, arg } = option.DefElem;
      if (!arg) continue;
      if (defname === 'language' && 'String' in arg) language = arg.String.sval ?? '';
      if (defname === 'security' && 'Boolean' in arg) isSecurityDefiner = !!arg.Boolean.boolval;
      if (defname === 'as' && 'List' in arg) body = strings(arg.List.items)[0];
      if (
        defname === 'set' &&
        'VariableSetStmt' in arg &&
        arg.VariableSetStmt.name === 'search_path'
      ) {
        searchPath = (arg.VariableSetStmt.args ?? []).map((value) =>
          'A_Const' in value ? (value.A_Const.sval?.sval ?? '') : '',
        );
      }
    }

    if (isSecurityDefiner && searchPath.at(-1) !== 'pg_temp') {
      // Otherwise the caller could make the function read a temporary table of theirs.
      this.#problem(`${name} is security definer and needs "set search_path = public, pg_temp"`);
    }
    if (language === 'sql') {
      if (body !== undefined) await parse(body);
    } else if (language === 'plpgsql') {
      // This parser takes the whole statement, which the tree no longer holds as text.
      await parsePlPgSQL(
        `create function f() returns void language plpgsql as ${quote(body ?? '')}`,
      );
    } else this.#problem(`${name} uses the language ${language}, which is not allowed`);
  }

  #createView(stmt: ViewStmt): void {
    const isInvoker = (stmt.options ?? []).some(
      (option) =>
        'DefElem' in option &&
        option.DefElem.defname === 'security_invoker' &&
        option.DefElem.arg &&
        'String' in option.DefElem.arg &&
        option.DefElem.arg.String.sval === 'true',
    );
    if (!isInvoker) {
      // Otherwise the policies are applied to the owner of the view and not to the reader.
      this.#problem(`the view ${stmt.view?.relname ?? ''} needs "with (security_invoker = true)"`);
    }
  }

  #tableName(relation: RangeVar | undefined): string {
    const name = relation?.relname ?? '';
    if (relation?.schemaname !== undefined || relation?.relpersistence !== 'p') {
      this.#problem(`${name} must be a normal table, written without a schema`);
    }
    return name;
  }
}

function companyKey(table: string): string {
  return table === 'companies' ? 'id' : 'company_id';
}

function isReadForOtherRoles({ cmd_name, roles = [] }: CreatePolicyStmt): boolean {
  const names = roles.map((node) => roleName('RoleSpec' in node ? node.RoleSpec : {}));
  return cmd_name === 'select' && names.every((name) => ROLES_WITH_READ_POLICIES.includes(name));
}

function roleName({ roletype, rolename = '' }: RoleSpec): string {
  return roletype === 'ROLESPEC_CSTRING' ? rolename : '';
}

function strings(nodes: readonly Node[] = []): string[] {
  return nodes.map((node) => ('String' in node ? (node.String.sval ?? '') : ''));
}

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

async function parseOne(sql: string): Promise<Node> {
  const stmt = (await parse(sql)).stmts?.[0]?.stmt;
  if (!stmt) throw new Error('Expected one statement');
  return stmt;
}

/** Compares two parse trees without the positions in the text. */
function sameSql(a: Node, b: Node): boolean {
  const withoutPositions = (node: Node): unknown =>
    JSON.parse(
      JSON.stringify(node, (key, value: unknown) => (key.endsWith('location') ? undefined : value)),
    );
  return isDeepStrictEqual(withoutPositions(a), withoutPositions(b));
}

if (import.meta.main) {
  const migrations = await readMigrations();
  const { tables, problems } = await checkMigrations(migrations);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
  else {
    console.log(`Checked ${migrations.length} migrations with ${tables.size} tables: no problems`);
  }
}
