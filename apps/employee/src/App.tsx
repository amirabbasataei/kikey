import { brand } from '@kikey/contracts';

export function App() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">{brand.displayName}</h1>
      <p className="mt-2">ثبت ورود و خروج، مرخصی و فیش حقوقی</p>
    </main>
  );
}
