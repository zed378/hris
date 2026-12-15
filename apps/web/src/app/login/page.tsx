'use client';

import { Field, Live, useFields } from '@/components/feedback.tsx';
import { networkMessage } from '@/lib/messages.ts';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, useSession } from '@/lib/session.tsx';

const inputClass = 'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-brand-700';

export default function LoginPage() {
  const { status, login } = useSession();
  const router = useRouter();

  const { fields, report, clearFields } = useFields();
  const [tenantCode, setTenantCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'authenticated') router.replace('/');
  }, [status, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    clearFields();
    setError(null);
    try {
      await login({ tenantCode, email, password });
      router.replace('/');
    } catch (caught) {
      setError(caught instanceof ApiError ? report(caught) : networkMessage);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 data-page-title="Masuk" className="text-2xl font-semibold tracking-tight">HRMS</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Masuk ke akun perusahaan Anda
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <label className="block">
            <span className="text-sm font-medium">Kode perusahaan</span>
            <span className="ml-1 text-xs text-slate-400">(Diberikan saat perusahaan Anda mendaftar)</span>
            <Field name="tenantCode" fields={fields}>
              <input required value={tenantCode} className={inputClass}
                onChange={(e) => setTenantCode(e.target.value)}
                autoComplete="organization" placeholder="contoh: demo" />
            </Field>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Email</span>
            <Field name="email" fields={fields}>
              <input required type="email" value={email} className={inputClass}
                onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
            </Field>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Kata sandi</span>
            <Field name="password" fields={fields}>
              <input required type="password" value={password} className={inputClass}
                onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
          </label>

          {error && (
            <p
              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
            ><Live error>
              {error}
            </Live></p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-60"
          >
            {busy ? <Live>Memproses…</Live> : 'Masuk'}
          </button>
        </form>

        {/* Jalur pendaftaran mandiri. Tanpa tautan ini, satu-satunya cara
            perusahaan baru masuk adalah menghubungi tim — yaitu tepat yang
            hendak dihapus Fase 6. */}
        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Perusahaan Anda belum terdaftar?{' '}
          <Link href="/register" className="text-brand-600 underline">
            Daftar gratis 14 hari
          </Link>
        </p>
      </div>
    </main>
  );
}
