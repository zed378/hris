import Link from 'next/link';
import { Live } from './feedback.tsx';
import { menuLeaves } from '@/lib/mobile-menu.ts';
import type { Refusal } from '@/lib/use-page-session.ts';

const modules = new Map([
  ['employee', ['Data Karyawan', 'Kelola data karyawan, struktur organisasi, dan kontrak kerja.']],
  ['attendance', ['Presensi', 'Atur jadwal kerja, catat kehadiran, dan lihat rekap presensi.']],
  ['leave', ['Cuti', 'Ajukan dan setujui cuti, periksa saldo, dan lihat kalender tim.']],
  ['payroll', ['Penggajian', 'Kelola komponen gaji, proses penggajian, dan lihat slip gaji.']],
]);

export function RefusedState({
  refusal,
  menu,
  detail = false,
  active = false,
}: {
  refusal: Refusal;
  menu: Parameters<typeof menuLeaves>[0];
  detail?: boolean;
  active?: boolean;
}) {
  const denied = refusal.status === 403;
  const subscription = menuLeaves(menu).find((item) => item.code === 'settings.subscription');
  const info = modules.get(refusal.code);
  const label = info?.[0] ?? 'Modul';
  const link = 'inline-flex min-h-11 items-center px-3 underline underline-offset-4';
  return (
    <section className="mx-auto max-w-lg py-10 text-center">
      <h1 className="text-xl font-semibold">
        <Live error={!active}>{denied
          ? 'Anda tidak memiliki akses ke halaman ini'
          : `${label} ${active ? 'sudah' : 'belum'} aktif`}</Live>
      </h1>
      {!denied && (
        <div className="mt-3 space-y-3 text-sm text-slate-700 dark:text-slate-300">
          {info && <p>{info[1]}</p>}
          {!active &&
            (subscription ? (
              <Link className={link} href={subscription.path}>
                Kelola langganan
              </Link>
            ) : (
              <p>Hubungi pemilik akun perusahaan Anda untuk mengaktifkan modul ini.</p>
            ))}
          {!detail && info && (
            <Link className={link} href={`/modules/${refusal.code}`}>
              Tentang {label}
            </Link>
          )}
        </div>
      )}
      <Link href="/" className={`${link} mt-4 text-sm`}>
        Kembali ke beranda
      </Link>
    </section>
  );
}
