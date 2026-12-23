# Phase 1: owner checks

You need Docker Desktop and Git. The first build downloads images and packages, so it takes several minutes. Run all commands in the project folder.

None of this could run on the development machine, because it has no Docker and no PostgreSQL. A failure here is possible, and the output is what we need to fix it.

## Prepare

```zsh
git pull
docker compose version
cp .env.example .env
```

Docker Compose must be version 2.24.4 or newer. The example passwords in `.env` are fine for these checks, because the database is not reachable from outside. The database keeps the passwords of its first start, so change them now if you want your own.

## 1. The stack starts

```zsh
docker compose -f compose.yaml -f compose.dev.yaml up --build
```

Leave it running, and open a second terminal window in the same folder:

```zsh
docker compose -f compose.yaml -f compose.dev.yaml ps -a
curl http://localhost:8081/api/health
docker compose -f compose.yaml -f compose.dev.yaml exec api id -u
docker compose -f compose.yaml -f compose.dev.yaml exec web id -u
```

Expected:

- `db`, `api`, `worker` and `web` are **healthy**. This can take a minute.
- `migrate` is **Exited (0)**. It applies the migrations and stops. Its log says `Applied 0001_companies_and_users.sql, 0002_audit_log.sql`.
- `curl` prints `{"status":"ok"}`.
- Both `id -u` commands print `1000`, which means that the services do not run as root.
- <http://localhost:8081>, <http://localhost:8082> and <http://localhost:8083> show the employee app, the management app and the kiosk. They still contain only a title and one line of text.

If a port is in use, change `EMPLOYEE_PORT`, `ADMIN_PORT` or `KIOSK_PORT` in `.env` and start again.

## 2. One company cannot read another's data

These tests use their own database in memory. They do not touch the data of check 1, and both can run at the same time.

```zsh
docker compose -f compose.yaml -f compose.test.yaml build migrate test
docker compose -f compose.yaml -f compose.test.yaml run --rm test
```

Expected: `Tests  40 passed (40)`, and no failed tests.

Then remove the test containers:

```zsh
docker compose -f compose.yaml -f compose.test.yaml down -v
```

`-v` deletes the data. It is safe here because of `compose.test.yaml`. **Do not use `-v` with `compose.dev.yaml`**, unless you want an empty database.

## 3. Data survives a restart

With the stack of check 1 still running:

```zsh
docker compose -f compose.yaml -f compose.dev.yaml exec db psql -U postgres -d kikey -c "insert into companies (name) values ('Test company')"
docker compose -f compose.yaml -f compose.dev.yaml down
docker compose -f compose.yaml -f compose.dev.yaml up -d
docker compose -f compose.yaml -f compose.dev.yaml exec db psql -U postgres -d kikey -c "select name from companies"
docker compose -f compose.yaml -f compose.dev.yaml exec db psql -U kikey_app -d kikey -c "select name from companies"
docker compose -f compose.yaml -f compose.dev.yaml logs migrate
```

Expected:

- The first `select` shows `Test company`.
- The second one shows `(0 rows)`. It uses the role of the API, which sees nothing until a company is chosen.
- The log of `migrate` ends with `The database is up to date`.

Remove the test row and stop the stack:

```zsh
docker compose -f compose.yaml -f compose.dev.yaml exec db psql -U postgres -d kikey -c "delete from companies where name = 'Test company'"
docker compose -f compose.yaml -f compose.dev.yaml down
```

## 4. The images build for a server

Most servers have an `amd64` processor, while a Mac with Apple silicon has `arm64`.

```zsh
docker build --platform linux/amd64 -f deploy/Dockerfile.api -t kikey-api:amd64 .
docker build --platform linux/amd64 -f deploy/Dockerfile.web -t kikey-web:amd64 .
docker image inspect --format '{{.Architecture}}' kikey-api:amd64 kikey-web:amd64
```

Expected: both builds finish, and the last command prints `amd64` twice.

## Send back

- "Phase 1 works", or the number of the check that failed, with the last 50 lines of its output.
- For check 1, also the logs: `docker compose -f compose.yaml -f compose.dev.yaml logs > phase-01.log`. They contain no passwords.
