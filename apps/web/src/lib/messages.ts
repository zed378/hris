import type { ApiError as Envelope, ErrorCode, ErrorReason } from '@hrms/contracts';

export const networkMessage = 'Tidak dapat terhubung. Periksa koneksi Anda.';
export const moduleLabels = new Map(Object.entries({
  core: 'Pengaturan perusahaan', iam: 'Pengguna dan hak akses', employee: 'Karyawan',
  attendance: 'Presensi', leave: 'Cuti', payroll: 'Penggajian',
}));
interface AuditLabels { [key: string]: string | AuditLabels }

function auditEntries(labels: AuditLabels, prefix = ''): [string, string][] {
  return Object.entries(labels).flatMap(([key, label]) =>
    typeof label === 'string' ? [[prefix + key, label]] : auditEntries(label, `${prefix}${key}.`));
}

export const auditActionLabels = new Map(auditEntries({
  'attendance.consent.granted': 'Persetujuan presensi diberikan',
  'attendance.consent.withdrawn': 'Persetujuan presensi dicabut',
  'attendance.holiday.deleted': 'Hari libur dihapus',
  'attendance.holiday.upserted': 'Hari libur disimpan',
  'attendance.period.closed': 'Periode presensi ditutup',
  'attendance.policy.updated': 'Kebijakan presensi diubah',
  'attendance.punch.approved': 'Presensi disetujui',
  'attendance.punch.manual_entry': 'Presensi dicatat manual',
  'attendance.punch.rejected': 'Presensi ditolak',
  'attendance.record.exported': 'Rekap presensi diekspor',
  'attendance.schedule.generate': 'Jadwal kerja dibuat',
  'attendance.work_site.updated': 'Lokasi kerja diubah',
  auth: {
    login: { failed: 'Gagal masuk', locked: 'Akun dikunci sementara', succeeded: 'Berhasil masuk' },
    password: {
      reset_completed: 'Kata sandi diatur ulang',
      reset_requested: 'Pengaturan ulang kata sandi diminta',
    },
    'token.replay_refused': 'Token sesi lama ditolak sesaat setelah diperbarui',
    'token.reuse_detected': 'Penggunaan ulang token sesi terdeteksi',
  },
  'employee.contract.created': 'Kontrak kerja dibuat',
  'employee.created': 'Karyawan ditambahkan',
  'employee.department.created': 'Departemen dibuat',
  'employee.document.archived': 'Dokumen karyawan diarsipkan',
  'employee.document.uploaded': 'Dokumen karyawan diunggah',
  'employee.exported': 'Data karyawan diekspor',
  'employee.import.committed': 'Hasil impor karyawan disimpan',
  'employee.import.discarded': 'Impor karyawan dibatalkan',
  'employee.pii.unmasked': 'Data pribadi karyawan ditampilkan lengkap',
  'employee.placed': 'Penempatan karyawan dicatat',
  'employee.position.created': 'Jabatan dibuat',
  'employee.transferred': 'Karyawan dimutasi',
  'employee.updated': 'Data karyawan diubah',
  'iam.deny.added': 'Larangan akses ditambahkan',
  'iam.grant.added': 'Hak akses diberikan',
  'iam.grant.removed': 'Aturan akses dihapus',
  'iam.invitation.accepted': 'Undangan diterima',
  'iam.role.permissions_changed': 'Hak akses peran diubah',
  'iam.user.invited': 'Pengguna diundang',
  'leave.attachment.read': 'Lampiran cuti dibuka',
  'leave.attachment.uploaded': 'Lampiran cuti diunggah',
  'leave.balance.adjusted': 'Saldo cuti disesuaikan',
  'leave.joint_leave.applied': 'Cuti bersama diterapkan',
  'leave.joint_leave.reverted': 'Cuti bersama dibatalkan',
  leave: {
    request: {
      approved: 'Pengajuan cuti disetujui',
      cancelled: 'Pengajuan cuti dibatalkan',
      exported: 'Data pengajuan cuti diekspor',
      rejected: 'Pengajuan cuti ditolak',
    },
  },
  'payroll.component': { saved: 'Komponen gaji disimpan' },
  'payroll.payslip.exported': 'Slip gaji diekspor',
  'payroll.run.approved': 'Penggajian disetujui',
  'payroll.run.calculated': 'Gaji dihitung',
  'payroll.run.cancelled': 'Penggajian dibatalkan',
  'payroll.run.paid': 'Gaji dibayarkan',
  'payroll.salary.assigned': 'Struktur gaji ditetapkan',
  'report.attendance_monthly.read': 'Laporan presensi bulanan dibuka',
  'superuser.login': { failed: 'Admin platform gagal masuk', succeeded: 'Admin platform berhasil masuk' },
  'tenant.module': { disabled: 'Modul perusahaan dinonaktifkan', enabled: 'Modul perusahaan diaktifkan' },
  'tenant.data.exported': 'Data perusahaan diekspor',
  'tenant.provisioned': 'Akun perusahaan dibuat',
  'tenant.status.active': 'Akun perusahaan diaktifkan',
  'tenant.status.churned': 'Langganan perusahaan dihentikan',
  'tenant.status.suspended': 'Akun perusahaan ditangguhkan',
  'tenant.status.trial': 'Masa uji coba perusahaan dimulai',
}));

export const auditEntityLabels = new Map(auditEntries({
  attendance_consent: 'Persetujuan presensi', attendance_period: 'Periode presensi',
  attendance_policy: 'Kebijakan presensi', 'attendance.record': 'Rekap presensi',
  department: 'Departemen', employee: 'Karyawan', employee_contract: 'Kontrak kerja',
  employee_document: 'Dokumen karyawan', holiday: 'Hari libur', import_job: 'Impor karyawan',
  leave_attachment: 'Lampiran cuti', leave_balance: 'Saldo cuti', leave_request: 'Pengajuan cuti',
  leave: { request: 'Ekspor pengajuan cuti' }, payroll_component: 'Komponen gaji',
  'payroll.payslip': 'Slip gaji', payroll_run: 'Penggajian', position: 'Jabatan',
  punch_log: 'Catatan presensi', refresh_token_family: 'Sesi pengguna', report: 'Laporan',
  role: 'Peran', salary_structure: 'Struktur gaji', schedule: 'Jadwal kerja',
  superuser: 'Admin platform', tenant: 'Perusahaan', tenant_module: 'Modul perusahaan',
  user: 'Pengguna', work_site: 'Lokasi kerja',
}));

const generic = 'Terjadi kesalahan.';
const statusesForDisplay = new Map(Object.entries({
  ACTIVE: 'Aktif', INVITED: 'Diundang', SUSPENDED: 'Ditangguhkan', TRIAL: 'Uji coba', CHURNED: 'Berhenti berlangganan',
  PROBATION: 'Masa percobaan', RESIGNED: 'Mengundurkan diri', TERMINATED: 'Hubungan kerja berakhir',
  DRAFT: 'Draf', CALCULATING: 'Sedang dihitung', CALCULATED: 'Sudah dihitung', APPROVED: 'Disetujui',
  PAID: 'Sudah dibayar', FAILED: 'Gagal', CANCELLED: 'Dibatalkan',
}));

export function statusLabel(status: string) {
  return statusesForDisplay.get(status) ?? 'Status belum diketahui';
}

export const punchSources = new Map(Object.entries({
  WEB: 'Peramban', MOBILE: 'Aplikasi seluler', DEVICE: 'Mesin presensi', MANUAL: 'Entri manual',
}));
const signIn = 'Sesi Anda berakhir. Silakan masuk kembali.';

export const codeMessages: Record<ErrorCode, string> = {
  INVALID_CREDENTIALS: 'Data masuk tidak sesuai. Periksa kembali data Anda.',
  ACCOUNT_LOCKED: 'Akun Anda terkunci sementara. Coba lagi nanti atau pilih Lupa kata sandi.',
  ACCOUNT_SUSPENDED: 'Akun Anda dinonaktifkan. Hubungi pengelola akun perusahaan.',
  TOKEN_EXPIRED: signIn,
  TOKEN_INVALID: signIn,
  TOKEN_REUSE_DETECTED: signIn,
  TOKEN_STALE: 'Hak akses Anda berubah. Muat ulang halaman.',
  TENANT_MISMATCH: 'Akun perusahaan tidak sesuai. Masuk kembali dengan kode perusahaan yang benar.',
  TENANT_SUSPENDED: 'Akun perusahaan dinonaktifkan. Hubungi pemilik akun.',
  MODULE_NOT_SUBSCRIBED: 'Modul ini belum termasuk dalam langganan perusahaan Anda. Hubungi pemilik akun.',
  PERMISSION_DENIED: 'Anda tidak memiliki hak akses untuk tindakan ini. Hubungi pengelola akun perusahaan.',
  PERMISSION_CEILING: 'Anda tidak dapat memberikan izin yang tidak Anda miliki.',
  VALIDATION_FAILED: 'Ada isian yang belum sesuai. Periksa kembali data Anda.',
  NOT_FOUND: 'Data tidak ditemukan. Kembali ke daftar dan muat ulang.',
  CONFLICT: 'Perubahan tidak dapat disimpan. Muat ulang data dan coba lagi.',
  RATE_LIMITED: 'Terlalu banyak percobaan. Coba lagi nanti.',
  INTERNAL: generic,
};

export const reasonMessages: Record<ErrorReason, string> = {
  ACCOUNT_NOT_LINKED: 'Akun Anda belum terhubung dengan data karyawan. Hubungi HR.',
  ACTION_TOKEN_INVALID: 'Tautan tidak berlaku lagi. Minta tautan baru.',
  FILE_MISSING: 'Belum ada berkas. Pilih berkas yang akan diunggah.',
  FILE_TOO_LARGE: 'Berkas terlalu besar. Pilih berkas yang lebih kecil.',
  FILE_TYPE_NOT_ACCEPTED: 'Jenis berkas tidak sesuai. Pilih berkas dengan format yang didukung.',
  DUPLICATE_VALUE: 'Data ini sudah digunakan. Masukkan nilai lain.',
  PUNCH_EVIDENCE_REQUIRED: 'Bukti presensi belum lengkap. Periksa izin lokasi dan kamera, lalu coba lagi.',
  PUNCH_EVIDENCE_REQUIRED_OFF_NETWORK: 'Bukti presensi belum lengkap. Sambungkan perangkat ke jaringan kantor atau minta bantuan HR.',
  ATTENDANCE_PERIOD_CLOSED: 'Periode presensi sudah ditutup. Hubungi HR untuk koreksi.',
  PUNCH_DUPLICATE: 'Presensi ini sudah tercatat.',
  LEAVE_INVALID_RANGE: 'Tanggal akhir cuti mendahului tanggal mulai. Periksa kembali kedua tanggal.',
  LEAVE_ATTACHMENT_REQUIRED: 'Jenis cuti ini memerlukan lampiran. Unggah berkas pendukung.',
  LEAVE_ATTACHMENT_IN_USE: 'Lampiran sudah digunakan untuk pengajuan cuti lain. Unggah berkas baru.',
  LEAVE_NOT_ENTITLED: 'Masa kerja Anda belum memenuhi syarat untuk jenis cuti ini.',
  LEAVE_NO_WORKING_DAYS: 'Tidak ada hari kerja pada tanggal yang dipilih. Pilih tanggal lain.',
  LEAVE_INSUFFICIENT_BALANCE: 'Saldo cuti Anda tidak cukup. Kurangi jumlah hari cuti.',
  LEAVE_OVERLAP: 'Tanggal cuti bertumpang tindih dengan pengajuan lain. Pilih tanggal lain.',
  LEAVE_APPROVER_NOT_ELIGIBLE: 'Orang yang dipilih tidak dapat menyetujui cuti. Pilih penyetuju lain.',
  LEAVE_SELF_APPROVAL: 'Anda tidak dapat menyetujui pengajuan cuti sendiri. Minta persetujuan atasan.',
  LEAVE_ALREADY_DECIDED: 'Pengajuan cuti ini sudah diputuskan. Muat ulang daftar.',
};

type Details = Envelope['error']['details'];
type Permission = { code: string; description?: string | null };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly reason?: string,
    readonly details?: Details,
    readonly correlationId?: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      window.console.debug(this.message);
    }
  }
}

export function apiError(response: Response, body: unknown): ApiError {
  const error = (body as Envelope | null)?.error;
  const retry = response.headers.get('retry-after');
  const seconds = retry && !/^\d+$/.test(retry) ? (Date.parse(retry) - Date.now()) / 1000 : Number(retry);
  return new ApiError(response.status, error?.code ?? 'UNKNOWN', error?.message ?? generic,
    error?.reason, error?.details, error?.correlationId, Number.isFinite(seconds) && seconds > 0 ? seconds : undefined);
}

export async function readError(response: Response) {
  return apiError(response, await response.json().catch(() => null));
}

export function permissionLabel(permission: Permission) {
  const label = permission.description?.trim();
  if (!label || label === permission.code || /\w+\.\w+\.\w+/.test(label)) return undefined;
  return label.replace('permission-nya', 'hak aksesnya').replace('dashboard', 'beranda').replace('masking', 'penyamaran');
}

const statuses: Record<number, string> = {
  400: codeMessages.VALIDATION_FAILED, 401: signIn, 402: codeMessages.MODULE_NOT_SUBSCRIBED,
  403: codeMessages.PERMISSION_DENIED, 404: codeMessages.NOT_FOUND, 409: codeMessages.CONFLICT,
  410: 'Berkas sudah diarsipkan.', 413: reasonMessages.FILE_TOO_LARGE,
  423: codeMessages.ACCOUNT_LOCKED, 429: codeMessages.RATE_LIMITED,
  503: 'Layanan sedang sibuk. Coba lagi sebentar lagi.',
};

const numbers = new Intl.NumberFormat('id-ID');
const fields = new Map(Object.entries({ code: 'Kode', email: 'Alamat email', ownerEmail: 'Alamat email', tenantCode: 'Kode perusahaan', employeeNumber: 'Nomor karyawan', name: 'Nama' }));

export function messageFor(error: Omit<ApiError, keyof Error>, permissions: Permission[] = []): string {
  const { status, code, reason, details, correlationId, retryAfter } = error;
  if (status >= 500) {
    const text = statuses[status] ?? generic;
    return correlationId && /^[\w-]{1,128}$/.test(correlationId) ? `${text} Kode referensi: ${correlationId}` : text;
  }
  if (status === 410 || (status === 413 && !reason)) return statuses[status] ?? generic;
  if (code === 'INVALID_CREDENTIALS') return codeMessages.INVALID_CREDENTIALS;
  if (code === 'PERMISSION_CEILING') {
    if (details?.role?.[0] === 'TENANT_OWNER') return 'Hanya pemilik akun yang dapat mengubah hak akses pemilik akun.';
    const labels = permissions.filter((p) => details?.permissions?.includes(p.code)).map(permissionLabel).filter(Boolean);
    return [codeMessages.PERMISSION_CEILING, ...labels].join(' ');
  }
  if (retryAfter && (status === 429 || status === 423)) {
    const cause = status === 423 ? 'Akun Anda terkunci sementara.' : 'Terlalu banyak percobaan.';
    return `${cause} Coba lagi dalam ${numbers.format(Math.ceil(retryAfter / 60))} menit.`;
  }
  const fallback = Object.hasOwn(codeMessages, code) ? codeMessages[code as ErrorCode] : statuses[status] ?? generic;
  if (!reason || !Object.hasOwn(reasonMessages, reason)) return fallback;
  const text = reasonMessages[reason as ErrorReason];
  function amount(key: string) {
    const value = details?.[key]?.[0];
    return value && /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? numbers.format(Number(value)) : undefined;
  }
  switch (reason) {
    case 'PUNCH_EVIDENCE_REQUIRED':
    case 'PUNCH_EVIDENCE_REQUIRED_OFF_NETWORK': {
      const missing = details?.missing ?? [];
      const evidence = [missing.includes('location') && 'lokasi', missing.includes('photo') && 'foto'].filter(Boolean).join(' dan ');
      if (!evidence) return text;
      if (reason === 'PUNCH_EVIDENCE_REQUIRED') return `Presensi memerlukan ${evidence}. Lengkapi bukti tersebut, lalu coba lagi.`;
      return `Presensi tanpa ${evidence} hanya dapat dilakukan dari jaringan kantor. Sambungkan perangkat ke jaringan kantor, aktifkan izin di setelan peramban, gunakan mesin presensi, atau minta HR memasukkan koreksi manual.`;
    }
    case 'FILE_TOO_LARGE': return amount('maxBytes') ? `Berkas terlalu besar. Pilih berkas hingga ${amount('maxBytes')} bita.` : text;
    case 'DUPLICATE_VALUE': {
      const field = fields.get(details?.field?.[0] ?? '');
      return field ? `${field} sudah digunakan. Masukkan nilai lain.` : text;
    }
    case 'ATTENDANCE_PERIOD_CLOSED': {
      const period = details?.period?.[0];
      return period && /^(0[1-9]|1[0-2])\/\d{4}$/.test(period) ? `Periode presensi ${period} sudah ditutup. Hubungi HR untuk koreksi.` : text;
    }
    case 'LEAVE_NOT_ENTITLED': return amount('minServiceMonths') && amount('serviceMonths')
      ? `Masa kerja Anda ${amount('serviceMonths')} bulan. Jenis cuti ini memerlukan masa kerja minimal ${amount('minServiceMonths')} bulan.` : text;
    case 'LEAVE_INSUFFICIENT_BALANCE': return amount('available') && amount('requested')
      ? `Saldo cuti Anda ${amount('available')} hari. Anda mengajukan ${amount('requested')} hari. Kurangi jumlah hari cuti.` : text;
    default: return text;
  }
}

export function fieldMessage(issue: unknown): string {
  const { code, minimum, maximum, origin, format } = (issue ?? {}) as Record<string, unknown>;
  const unit = origin === 'number' ? '' : origin === 'array' ? ' pilihan' : ' karakter';
  if (code === 'too_small' && typeof minimum === 'number') return `Minimal ${numbers.format(minimum)}${unit}`;
  if (code === 'too_big' && typeof maximum === 'number') return `Maksimal ${numbers.format(maximum)}${unit}`;
  if (code === 'invalid_format' && format === 'email') return 'Masukkan alamat email yang valid.';
  if (code === 'invalid_type') return 'Lengkapi isian ini dengan benar.';
  return 'Periksa kembali isian ini.';
}

export function fieldMessages(details?: Record<string, unknown[]>) {
  return Object.fromEntries(Object.entries(details ?? {}).filter(([, issues]) => Array.isArray(issues))
    .map(([field, issues]) => [field, [...new Set(issues.map(fieldMessage))]]));
}

export function mapValidation(
  error: { status: number; code: string; details?: Record<string, unknown[]> | undefined },
  names: string[],
) {
  const fields = new Map<string, string>();
  if (error.code !== 'VALIDATION_FAILED') return { fields, summary: '' };
  const issues = fieldMessages(error.details);
  for (const name of names) {
    if (Object.hasOwn(issues, name) && issues[name]?.length) fields.set(name, issues[name].join(' '));
  }
  const rest = Object.entries(issues).flatMap(([name, texts]) => fields.has(name) ? [] : texts);
  return { fields, summary: [...new Set(rest)].join(' ') || codeMessages.VALIDATION_FAILED };
}

const flags = new Map(Object.entries({
  OFFICE_IP_VERIFIED: 'Presensi dari jaringan kantor', WEB_UNVERIFIED_DEVICE: 'Presensi dari peramban. Keaslian lokasi tidak dapat diverifikasi.',
  MANUAL_ENTRY: 'Presensi dicatat secara manual', DEVICE_IMPORT_UNVERIFIED: 'Data mesin presensi belum terverifikasi',
  LOCATION_CONSENT_WITHHELD: 'Tanpa lokasi karena persetujuan lokasi tidak diberikan', NO_LOCATION: 'Lokasi tidak tersedia',
  OUTSIDE_GEOFENCE: 'Di luar radius lokasi kerja', LOW_GPS_ACCURACY: 'Akurasi lokasi rendah',
  PHOTO_CONSENT_WITHHELD: 'Tanpa foto karena persetujuan foto tidak diberikan', NO_PHOTO: 'Foto tidak tersedia',
  PHOTO_REUSED: 'Foto sudah digunakan untuk presensi lain',
  CLOCK_SKEW: 'Waktu perangkat berbeda dari waktu pencatatan', MOCK_LOCATION: 'Perangkat melaporkan lokasi simulasi',
}));

export function leaveLedgerNote(entryType: string, note: string | null) {
  if (!note || entryType === 'ADJUST') return note;
  return note
    .replace(/^Held for (CUTI-)/, 'Ditahan untuk $1')
    .replace(/^Approved: (CUTI-)/, 'Disetujui: $1')
    .replace(/^Rejected: (CUTI-)/, 'Ditolak: $1')
    .replace(/^Cancelled: (CUTI-)/, 'Dibatalkan: $1')
    .replace(/^Annual allowance (\d{4})$/, 'Jatah tahunan $1')
    .replace(/^Service anniversary allowance (\d{4})$/, 'Jatah berdasarkan masa kerja $1')
    .replace(/^Monthly accrual (\d{4}) — ([\d.]+) days earned$/, 'Akrual bulanan $1 sebesar $2 hari');
}

export function flagMessage(code: string) {
  return flags.get(code) ?? 'Presensi perlu ditinjau.';
}
