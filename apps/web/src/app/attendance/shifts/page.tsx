'use client';

import { Field, Live, useFields } from '@/components/feedback.tsx';
import { DataTable } from '@/components/data-table.tsx';
import { readError } from '@/lib/messages.ts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/app-shell.tsx';
import { usePageSession } from '@/lib/use-page-session.ts';

/**
 * Shift dan jadwal kerja (dokumen 10 §5).
 *
 * Menu "Shift & Jadwal" sudah ada di basis data sejak seed pertama dan sudah
 * tampil bagi setiap HR yang membuka sidebar — menuju halaman yang tidak pernah
 * ada. Halaman ini yang mengisinya.
 *
 * Yang dikerjakan di sini bukan kenyamanan. Tabel `attendance.schedules` dibaca
 * dua modul — presensi memakainya untuk memutuskan status `DAY_OFF`, cuti untuk
 * menghitung hari kerja — tetapi tidak ada satu pun yang mengisinya, sehingga
 * keduanya jatuh ke anggapan Senin–Jumat. Anggapan itu salah untuk sebagian
 * besar tenant yang dituju produk ini: pabrik enam hari kerja, ritel yang libur
 * hari Senin, satpam tiga shift yang liburnya berputar.
 *
 * Pada pabrik enam hari, pengajuan cuti Senin–Sabtu memotong lima hari saldo
 * untuk enam hari kerja yang ditinggalkan. Perusahaan kehilangan satu hari
 * setiap kali, dan angkanya tetap masuk akal sehingga tidak ada yang
 * menyadarinya.
 */

interface Shift {
  id: string;
  code: string;
  name: string;
  start: string;
  end: string;
  crossesMidnight: boolean;
  graceMinutes: number;
  breakMinutes: number;
}

interface Employee {
  id: string;
  employeeNumber: string;
  fullName: string;
}

interface Holiday {
  id: string;
  date: string;
  name: string;
  isJointLeave: boolean;
}

interface Policy {
  requireLocation: boolean;
  requirePhoto: boolean;
  onPermissionDenied: 'BLOCK' | 'ALLOW_FLAGGED' | 'FALLBACK_ONLY';
  autoApproveThreshold: number;
  photoRetentionDays: number;
  /**
   * Whether any work site has an office network registered.
   *
   * Sent with the policy because `FALLBACK_ONLY` silently means
   * `ALLOW_FLAGGED` without one, and a setting that quietly does nothing is
   * exactly what this screen must stop presenting as a choice.
   */
  officeNetworkConfigured: boolean;
}

interface GenerateResult {
  created: number;
  updated: number;
  skipped: number;
  outsideEmployment: number;
  employees: number;
}

const HARI = [
  { value: 0, label: 'Minggu' },
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
] as const;

/** Pola siap pakai. Yang paling sering dipakai tidak boleh menuntut sepuluh klik. */
const POLA = [
  { label: 'Senin–Jumat', dayOffs: [0, 6] },
  { label: 'Senin–Sabtu (pabrik)', dayOffs: [0] },
  { label: 'Libur Senin (ritel)', dayOffs: [1] },
  { label: 'Tujuh hari (shift berputar)', dayOffs: [] },
] as const;

export default function ShiftsPage() {
  const { api, refusal, rawApi } = usePageSession('attendance');

  const { fields, report, clearFields } = useFields();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dayOffs, setDayOffs] = useState<number[]>([0, 6]);
  const [shiftId, setShiftId] = useState<string>('');
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(() => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [policy, setPolicy] = useState<Policy | null>(null);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policyMsg, setPolicyMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const [tahun, setTahun] = useState(() => new Date().getUTCFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidayForm, setHolidayForm] = useState({ date: '', name: '', isJointLeave: false });
  const [holidayMsg, setHolidayMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [shiftRes, empRes] = await Promise.all([
      api('/api/attendance/shifts'),
      rawApi('/api/employees?limit=500&status=ACTIVE'),
    ]);
    if (shiftRes.ok) setShifts(((await shiftRes.json()) as { shifts: Shift[] }).shifts);
    if (empRes.ok) setEmployees(((await empRes.json()) as { employees: Employee[] }).employees);
    setLoading(false);
  }, [api, rawApi]);

  const loadPolicy = useCallback(async () => {
    const response = await api('/api/attendance/policy');
    if (response.ok) setPolicy((await response.json()) as Policy);
  }, [api]);

  /**
   * Menyimpan satu perubahan sekaligus menerapkannya di layar.
   *
   * Yang dikirim hanya field yang berubah, bukan seluruh kebijakan. Mengirim
   * semuanya berarti dua orang yang menyunting bersamaan saling menimpa
   * setelan yang tidak mereka sentuh.
   */
  const simpanPolicy = useCallback(
    async (perubahan: Partial<Policy>) => {
      setPolicyBusy(true);
      clearFields();
      setPolicyMsg(null);

      const response = await api('/api/attendance/policy', {
        method: 'PUT',
        body: JSON.stringify(perubahan),
      });

      if (response.ok) {
        setPolicy((await response.json()) as Policy);
        setPolicyMsg({ text: 'Tersimpan. Berlaku untuk ketukan berikutnya.' });
      } else {
        setPolicyMsg({ text: report(await readError(response)), error: true });
      }
      setPolicyBusy(false);
    },
    [api, clearFields, report],
  );

  const loadHolidays = useCallback(async () => {
    const response = await api(`/api/attendance/holidays?year=${tahun}`);
    if (response.ok) setHolidays(((await response.json()) as { holidays: Holiday[] }).holidays);
  }, [api, tahun]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadHolidays();
  }, [loadHolidays]);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  const simpanHoliday = useCallback(async () => {
    clearFields();
    setHolidayMsg(null);
    const response = await api('/api/attendance/holidays', {
      method: 'POST',
      body: JSON.stringify({ entries: [holidayForm] }),
    });
    if (response.ok) {
      const json = (await response.json()) as { created: number; updated: number; revertedDays: number };
      setHolidayForm({ date: '', name: '', isJointLeave: false });
      setHolidayMsg({ text: json.revertedDays > 0
          ? `Tersimpan. ${json.revertedDays} hari jatah cuti dikembalikan karena tanggal ini tidak lagi ditandai cuti bersama.`
          : 'Tersimpan.' });
      void loadHolidays();
    } else {
      setHolidayMsg({ text: report(await readError(response)), error: true });
    }
  }, [api, holidayForm, loadHolidays, clearFields, report]);

  const hapusHoliday = useCallback(
    async (holiday: Holiday) => {
      clearFields();
      setHolidayMsg(null);
      const response = await api('/api/attendance/holidays', {
        method: 'DELETE',
        body: JSON.stringify({ id: holiday.id }),
      });
      if (response.ok) {
        const json = (await response.json()) as { reverted: { employees: number; days: number } };
        setHolidayMsg({ text: json.reverted.days > 0
            ? `Dihapus. ${json.reverted.days} hari jatah cuti dikembalikan kepada ${json.reverted.employees} karyawan.`
            : 'Dihapus.' });
        void loadHolidays();
      } else {
        setHolidayMsg({ text: 'Gagal menghapus.', error: true });
      }
    },
    [api, loadHolidays, clearFields],
  );

  const hariKerjaSeminggu = useMemo(() => 7 - dayOffs.length, [dayOffs]);

  const generate = useCallback(async () => {
    setBusy(true);
    clearFields();
    setError(null);
    setResult(null);

    const response = await api('/api/attendance/schedules', {
      method: 'POST',
      body: JSON.stringify({
        employeeIds: [...selected],
        from,
        to,
        shiftId: shiftId || null,
        dayOffWeekdays: dayOffs,
        overwrite,
      }),
    });

    if (response.ok) {
      setResult((await response.json()) as GenerateResult);
    } else {
      setError(report(await readError(response)));
    }
    setBusy(false);
  }, [api, selected, from, to, shiftId, dayOffs, overwrite, clearFields, report]);

  return (
    <AppShell refusal={refusal}>
      <h1 className="text-2xl font-semibold">Shift &amp; Jadwal</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
        Jadwal menentukan hari mana yang terhitung hari kerja — bagi presensi
        maupun bagi pemotongan saldo cuti. Selama seorang karyawan belum
        dijadwalkan, sistem menganggapnya bekerja Senin–Jumat.
      </p>

      <section className="mt-6">
        <h2 className="text-lg font-medium">Shift</h2>
        {loading ? (
          <p className="mt-2 text-sm text-slate-500"><Live>Memuat…</Live></p>
        ) : shifts.length === 0 ? (
          <p className="mt-2 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Belum ada shift. Jadwal tetap dapat dibangkitkan tanpa shift — hari
            kerja dan hari libur tetap tercatat — tetapi keterlambatan tidak
            dapat dihitung tanpa jam masuk.
          </p>
        ) : (
          <div className="mt-2">
            <DataTable className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th scope="col" className="py-2 pr-6">Kode</th>
                  <th scope="col" className="py-2 pr-6">Nama</th>
                  <th scope="col" className="py-2 pr-6">Jam</th>
                  <th scope="col" className="py-2 pr-6">Toleransi</th>
                  <th scope="col" className="py-2">Istirahat</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => (
                  <tr key={s.id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-2 pr-6 font-mono text-xs">{s.code}</td>
                    <td className="py-2 pr-6">{s.name}</td>
                    <td className="py-2 pr-6">
                      {s.start}–{s.end}
                      {s.crossesMidnight && (
                        <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs dark:bg-slate-700">
                          lewat tengah malam
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-6">{s.graceMinutes} menit</td>
                    <td className="py-2">{s.breakMinutes} menit</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        )}
      </section>

      <section className="mt-10 max-w-4xl">
        <h2 className="text-lg font-medium">Kebijakan presensi</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Keempat setelan ini menentukan berapa banyak presensi yang masuk
          antrean tinjauan dan berapa lama foto wajah disimpan. Keputusannya
          milik perusahaan Anda — proyek konstruksi dan kantor konsultan punya
          jawaban yang berbeda.
        </p>

        {policy && (
          <div className="mt-4 space-y-4">
            <label className="flex items-start gap-2 text-sm">
              <Field name="requirePhoto" fields={fields}>
                <input
                  type="checkbox"
                  checked={policy.requirePhoto}
                  disabled={policyBusy}
                  onChange={(e) => void simpanPolicy({ requirePhoto: e.target.checked })}
                  className="mt-1"
                />
              </Field>
              <span>
                Wajib foto swafoto
                <span className="block text-xs text-slate-500">
                  Dimatikan berarti ketiadaan foto tidak lagi menurunkan skor
                  kepercayaan — tandanya tetap muncul, tetapi tidak lagi
                  membanjiri antrean tinjauan.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 text-sm">
              <Field name="requireLocation" fields={fields}>
                <input
                  type="checkbox"
                  checked={policy.requireLocation}
                  disabled={policyBusy}
                  onChange={(e) => void simpanPolicy({ requireLocation: e.target.checked })}
                  className="mt-1"
                />
              </Field>
              <span>
                Wajib data lokasi
                <span className="block text-xs text-slate-500">
                  Matikan untuk staf yang bekerja dari rumah atau berpindah-pindah.
                </span>
              </span>
            </label>

            <label className="block text-sm">
              <span className="block text-slate-600 dark:text-slate-400">
                Bila karyawan menolak izin lokasi atau kamera
              </span>
              <Field name="onPermissionDenied" fields={fields}>
                <select
                  value={policy.onPermissionDenied}
                  disabled={policyBusy}
                  onChange={(e) =>
                    void simpanPolicy({
                      onPermissionDenied: e.target.value as Policy['onPermissionDenied'],
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900 sm:w-96"
                >
                  <option value="ALLOW_FLAGGED">
                    Tetap catat, tandai untuk ditinjau (disarankan)
                  </option>
                  <option value="BLOCK">Tolak — arahkan ke mesin absensi atau koreksi manual</option>
                  <option value="FALLBACK_ONLY">Hanya dari jaringan kantor</option>
                </select>
              </Field>
              {/*
                Peringatan ini muncul karena BLOCK adalah satu-satunya pilihan
                yang dapat menghentikan seseorang bekerja. Karyawan yang ditolak
                di gerbang pabrik pukul tujuh pagi tidak dapat berbuat apa-apa
                dengan pesan yang tidak memberitahunya harus ke mana.
              */}
              {policy.onPermissionDenied === 'BLOCK' && (
                <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                  Karyawan tanpa izin lokasi atau kamera tidak akan dapat
                  mengetuk presensi sama sekali. Pastikan mesin absensi tersedia,
                  atau HR siap memasukkan koreksi manual.
                </span>
              )}
              {policy.onPermissionDenied === 'FALLBACK_ONLY' &&
                (policy.officeNetworkConfigured ? (
                  <span className="mt-1 block text-xs text-slate-500">
                    Presensi tanpa lokasi atau foto hanya diterima dari jaringan
                    kantor yang terdaftar di{' '}
                    <a className="underline" href="/attendance/sites">
                      Lokasi Kerja
                    </a>
                    . Presensi yang buktinya lengkap tidak terpengaruh.
                  </span>
                ) : (
                  <span className="mt-1 block text-xs text-amber-700 dark:text-amber-300">
                    Belum ada lokasi kerja yang punya jaringan kantor terdaftar —
                    sampai ada, pilihan ini berperilaku sama dengan &ldquo;tetap
                    catat, tandai&rdquo;. Daftarkan jaringannya di{' '}
                    <a className="underline" href="/attendance/sites">
                      Lokasi Kerja
                    </a>
                    .
                  </span>
                ))}
            </label>

            <label className="block text-sm">
              <span className="block text-slate-600 dark:text-slate-400">
                Ambang tinjauan — skor di bawah ini masuk antrean HR
              </span>
              <Field name="autoApproveThreshold" fields={fields}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={policy.autoApproveThreshold}
                  disabled={policyBusy}
                  onBlur={(e) => {
                    const nilai = Number(e.target.value);
                    if (nilai !== policy.autoApproveThreshold) {
                      void simpanPolicy({ autoApproveThreshold: nilai });
                    }
                  }}
                  className="mt-1 w-24 rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </Field>
              {/*
                Angka 12% berasal dari docs/PLAN/12 §11: bila lebih dari itu masuk
                antrean, HR berhenti meninjau dan skornya menjadi teater. Itu
                kegagalan yang tidak menghasilkan galat apa pun — ia terlihat
                seperti sistem yang bekerja.
              */}
              <span className="mt-1 block text-xs text-slate-500">
                Semakin tinggi, semakin banyak yang ditinjau. Bila lebih dari 12%
                presensi masuk antrean, HR akan berhenti meninjau — dan pada saat
                itu skornya berhenti berarti apa pun.
              </span>
            </label>

            <label className="block text-sm">
              <span className="block text-slate-600 dark:text-slate-400">
                Retensi foto presensi (hari)
              </span>
              <Field name="photoRetentionDays" fields={fields}>
                <input
                  type="number"
                  min={1}
                  max={730}
                  defaultValue={policy.photoRetentionDays}
                  disabled={policyBusy}
                  onBlur={(e) => {
                    const nilai = Number(e.target.value);
                    if (nilai !== policy.photoRetentionDays) {
                      void simpanPolicy({ photoRetentionDays: nilai });
                    }
                  }}
                  className="mt-1 w-24 rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </Field>
              <span className="mt-1 block text-xs text-slate-500">
                Foto wajah adalah data pribadi; UU PDP menuntutnya tidak disimpan
                lebih lama dari keperluannya. Perubahan berlaku untuk foto yang
                diambil setelah ini — foto yang sudah ada tunduk pada janji yang
                berlaku saat ia diambil.
              </span>
            </label>

            {policyMsg && (
              <p className="text-sm text-slate-600 dark:text-slate-400"><Live error={policyMsg.error}>{policyMsg.text}</Live></p>
            )}
          </div>
        )}
      </section>

      <section className="mt-10 max-w-4xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Hari libur &amp; cuti bersama</h2>
          <Field name="year" label="Tahun">
            <input
              type="number"
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </Field>
        </div>

        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tanggal libur nasional ditetapkan SKB 3 Menteri setiap tahun dan
          sebagian mengikuti penanggalan Hijriah, sehingga tidak dapat dihitung
          di muka — ia harus dimasukkan di sini. Tanpa tanggalnya, cuti yang
          diajukan melintasi hari libur akan memotong saldo, dan rekap presensi
          akan mencatat semua orang alfa.
        </p>

        {holidays.length === 0 ? (
          <p className="mt-3 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Belum ada hari libur untuk {tahun}.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {holidays.map((holiday) => (
              <li key={holiday.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-28 font-mono text-xs text-slate-500">{holiday.date}</span>
                <span className="flex-1">{holiday.name}</span>
                {holiday.isJointLeave && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    cuti bersama — memotong jatah
                  </span>
                )}
                <button
                  onClick={() => void hapusHoliday(holiday)}
                  className="text-xs text-rose-600 underline"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="block text-slate-600 dark:text-slate-400">Tanggal</span>
            <Field name="date" fields={fields}>
              <input
                type="date"
                value={holidayForm.date}
                onChange={(e) => setHolidayForm((f) => ({ ...f, date: e.target.value }))}
                className="mt-1 rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
          </label>
          <label className="flex-1 text-sm">
            <span className="block text-slate-600 dark:text-slate-400">Nama</span>
            <Field name="name" fields={fields}>
              <input
                value={holidayForm.name}
                onChange={(e) => setHolidayForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="mis. Hari Raya Idul Fitri"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
          </label>
          {/*
            Pembedaan ini bukan tata nama, dan karena itu dijelaskan di layar.
            SKB 3 Menteri menetapkan cuti bersama sebagai PENGURANG jatah cuti
            tahunan; libur nasional tidak. Salah menandai berarti perusahaan
            memberi empat hari libur berbayar tambahan per karyawan per tahun,
            atau memotong jatah yang seharusnya utuh — dan keduanya tidak akan
            terlihat sampai seseorang menghitung ulang saldonya sendiri.
          */}
          <label className="flex items-center gap-2 pb-2 text-sm">
            <Field name="isJointLeave" fields={fields}>
              <input
                type="checkbox"
                checked={holidayForm.isJointLeave}
                onChange={(e) => setHolidayForm((f) => ({ ...f, isJointLeave: e.target.checked }))}
              />
            </Field>
            Cuti bersama
          </label>
          <button
            onClick={() => void simpanHoliday()}
            disabled={!holidayForm.date || holidayForm.name.trim().length < 2}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
          >
            Simpan
          </button>
        </div>

        {holidayForm.isJointLeave && (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
            Cuti bersama memotong jatah cuti tahunan setiap karyawan sebanyak
            satu hari. Pemotongannya berjalan otomatis dan tercatat di buku besar
            saldo; menghapus tanggal ini mengembalikannya.
          </p>
        )}

        {holidayMsg && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400"><Live error={holidayMsg.error}>{holidayMsg.text}</Live></p>
        )}
      </section>

      <section className="mt-10 max-w-4xl">
        <h2 className="text-lg font-medium">Bangkitkan jadwal</h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="block text-slate-600 dark:text-slate-400">Dari tanggal</span>
            <Field name="from" fields={fields}>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
          </label>
          <label className="text-sm">
            <span className="block text-slate-600 dark:text-slate-400">Sampai tanggal</span>
            <Field name="to" fields={fields}>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </Field>
          </label>
        </div>

        <div className="mt-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">Pola siap pakai</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {POLA.map((p) => (
              <button
                key={p.label}
                onClick={() => setDayOffs([...p.dayOffs])}
                className={`rounded-full border px-3 py-1 text-sm transition ${
                  p.dayOffs.length === dayOffs.length &&
                  p.dayOffs.every((d) => dayOffs.includes(d))
                    ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-100'
                    : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <fieldset className="mt-4">
          <legend className="text-sm text-slate-600 dark:text-slate-400">
            Hari libur mingguan — {hariKerjaSeminggu} hari kerja seminggu
          </legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {HARI.map((h) => (
              <label key={h.value} className="flex items-center gap-2 text-sm">
                <Field name="dayOffWeekdays" fields={fields}>
                  <input
                    type="checkbox"
                    checked={dayOffs.includes(h.value)}
                    onChange={(e) =>
                      setDayOffs((prev) =>
                        e.target.checked
                          ? [...prev, h.value]
                          : prev.filter((d) => d !== h.value),
                      )
                    }
                  />
                </Field>
                {h.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-4 block text-sm">
          <span className="block text-slate-600 dark:text-slate-400">Shift untuk hari masuk</span>
          <Field name="shiftId" fields={fields}>
            <select
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900 sm:w-80"
            >
              <option value="">Tanpa shift tetap</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.start}–{s.end})
                </option>
              ))}
            </select>
          </Field>
        </label>

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Karyawan — {selected.size} dipilih
            </p>
            <div className="flex gap-3 text-sm">
              <button
                onClick={() => setSelected(new Set(employees.map((e) => e.id)))}
                className="text-brand-600 underline"
              >
                Pilih semua
              </button>
              <button onClick={() => setSelected(new Set())} className="text-brand-600 underline">
                Kosongkan
              </button>
            </div>
          </div>

          <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-slate-200 p-2 dark:border-slate-800">
            {employees.map((e) => (
              <label key={e.id} className="flex items-center gap-2 py-1 text-sm">
                <Field name="employeeIds" fields={fields}>
                  <input
                    type="checkbox"
                    checked={selected.has(e.id)}
                    onChange={(ev) =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (ev.target.checked) next.add(e.id);
                        else next.delete(e.id);
                        return next;
                      })
                    }
                  />
                </Field>
                <span className="font-mono text-xs text-slate-500">{e.employeeNumber}</span>
                {e.fullName}
              </label>
            ))}
          </div>
        </div>

        {/*
          Menimpa harus diminta, tidak pernah menjadi default. Baris jadwal yang
          sudah ada mungkin hasil penyesuaian tangan — tukar shift antar-karyawan,
          libur pengganti yang sudah disepakati — dan menghapusnya diam-diam
          adalah cara kehilangan kepercayaan pada penjadwalan dalam satu kali pakai.
        */}
        <label className="mt-6 flex items-start gap-2 text-sm">
          <Field name="overwrite" fields={fields}>
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="mt-1"
            />
          </Field>
          <span>
            Timpa jadwal yang sudah ada
            <span className="block text-slate-500">
              Tanpa ini, tanggal yang sudah punya jadwal dilewati dan dilaporkan.
              Penyesuaian tangan — tukar shift, libur pengganti — tidak hilang.
            </span>
          </span>
        </label>

        <button
          onClick={() => void generate()}
          disabled={busy || selected.size === 0}
          className="mt-6 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          {busy ? <Live>Membangkitkan…</Live> : 'Bangkitkan jadwal'}
        </button>

        {error && (
          <p className="mt-3 rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><Live error>
            {error}
          </Live></p>
        )}

        {result && (
          <div className="mt-3 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            <p>
              <Live>{result.created} jadwal dibuat, {result.updated} diperbarui untuk{' '}
              {result.employees} karyawan.</Live>
            </p>
            {result.skipped > 0 && (
              <p className="mt-1"><Live error>
                {result.skipped} tanggal dilewati karena sudah punya jadwal. Centang
                &ldquo;timpa&rdquo; bila memang ingin menggantinya.
              </Live></p>
            )}
            {result.outsideEmployment > 0 && (
              // Disebut eksplisit, bukan didiamkan. Karyawan yang resign tetapi
              // punya jadwal sampai akhir tahun akan tercatat ALFA setiap hari,
              // dan angka kehadiran seluruh perusahaan ikut rusak.
              <p className="mt-1">
                <Live>{result.outsideEmployment} tanggal di luar masa kerja tidak
                dijadwalkan — sebelum tanggal masuk atau setelah tanggal keluar.</Live>
              </p>
            )}
          </div>
        )}
      </section>
    </AppShell>
  );
}
