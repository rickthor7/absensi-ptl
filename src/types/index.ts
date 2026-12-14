export type Role = 'santri' | 'musyrif' | 'admin';

export type AttendanceType = 'hadir' | 'izin' | 'alpa';

export type AttendanceStatus =
  | 'hadir_valid'
  | 'izin_diajukan'
  | 'izin_disetujui'
  | 'izin_ditolak'
  | 'perlu_tinjauan'
  | 'ditolak_lokasi'
  | 'belum_absen'
  | 'alpa';

export interface Profile {
  id: string;
  email?: string;
  password_hash?: string;
  full_name: string;
  nickname?: string; // Nama panggilan untuk Halo [Panggilan]
  role: Role;
  student_number?: string; // NIS
  group_name?: string; // Kamar / Kelompok
  generation?: string | number; // Angkatan (2023, 2024, 2025, 2026)
  class_tahfidz_pagi?: string; // Kelas Tahfidz Pagi (A, B, -)
  class_tahfidz_malam?: string; // Kelas Tahfidz Malam (A, B, -)
  tahfidz_assigned_class?: 'tahfidz_pagi_a' | 'tahfidz_pagi_b' | 'tahfidz_malam_a' | 'tahfidz_malam_b' | string;
  lid?: string; // Nomor LID / WhatsApp LID
  is_active: boolean;
  avatar_url?: string;
  phone?: string;
  created_at: string;
}

export interface Activity {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  active_days: number[]; // 1=Senin, 2=Selasa, ..., 7=Minggu
  start_time: string; // HH:mm format e.g. "04:15"
  end_time: string; // HH:mm format e.g. "05:15"
  crosses_midnight: boolean;
  location_lat: number;
  location_lng: number;
  radius_m: number;
  max_gps_accuracy_m: number;
  late_after_minutes?: number;
  description?: string;
}

export type SessionStatus = 'open' | 'closed';

export interface AttendanceSession {
  id: string; // e.g. `sess-${operational_date}-${activity_id}`
  activity_id: string;
  activity_name: string;
  activity_code: string;
  operational_date: string; // YYYY-MM-DD in WIB
  opens_at: string; // ISO string
  closes_at: string; // ISO string
  status: SessionStatus;
  duration_minutes: number; // 30, 60, 90, 120
  opened_by?: string;
  opened_by_name?: string;
  closed_at?: string;
  closed_by?: string;
  closed_by_name?: string;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  student_name: string;
  student_number?: string;
  group_name?: string;
  activity_id: string;
  activity_name: string;
  operational_date: string; // YYYY-MM-DD
  attendance_type: AttendanceType;
  status: AttendanceStatus;
  photo_path: string; // Base64 data URL or storage path
  latitude: number;
  longitude: number;
  gps_accuracy_m: number;
  location_captured_at: string;
  distance_from_site_m: number;
  submitted_at: string;
  permission_reason?: string;
  permission_batch_id?: string;
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  review_note?: string;
  audit_corrections?: {
    original_status: AttendanceStatus;
    corrected_status: AttendanceStatus;
    reason: string;
    corrected_by: string;
    corrected_at: string;
  }[];
  // Data integrasi absen manual Musyrif & deteksi ketidaksamaan
  musyrif_status?: 'hadir' | 'izin' | 'alpa';
  santri_status?: AttendanceStatus;
  has_discrepancy?: boolean;
  discrepancy_reason?: string;
  is_verified?: boolean;
  verified_at?: string;
  verified_by?: string;
  verified_by_name?: string;
  verification_note?: string;
  // Data Setoran Tahfidz (khusus kegiatan setoran pagi/malam)
  tahfidz_mode?: TahfidzMode; // 'ziyadah' | 'murojaah'
  tahfidz_juz?: number; // 1 - 30
  tahfidz_halaman?: number; // 1 - 20 (halaman awal)
  tahfidz_halaman_end?: number; // 1 - 20 (halaman akhir jika range)
  tahfidz_surah?: string;
  tahfidz_notes?: string;
  tahfidz_class?: 'tahfidz_pagi_a' | 'tahfidz_pagi_b' | 'tahfidz_malam_a' | 'tahfidz_malam_b' | string;
  tahfidz_ustadz_name?: string;
  tahfidz_status?: TahfidzValidationStatus;
  tahfidz_validated_by?: string;
  tahfidz_validated_by_name?: string;
  tahfidz_validated_at?: string;
  tahfidz_validation_note?: string;
}

export type TahfidzClassId = 'tahfidz_pagi_a' | 'tahfidz_pagi_b' | 'tahfidz_malam_a' | 'tahfidz_malam_b';
export type TahfidzMode = 'ziyadah' | 'murojaah';
export type TahfidzValidationStatus = 'menunggu_validasi' | 'lancar' | 'perlu_diulang' | 'tidak_lancar';

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  reason?: string;
  created_at: string;
}

export interface SppSettings {
  id: string; // 'default'
  monthly_amount: number; // e.g. 120000
  generation_amounts?: Record<string, number>; // Custom nominal per angkatan, e.g. { '2026': 170000 }
  bank_name: string; // e.g. 'Bank Syariah Indonesia (BSI)'
  bank_account_number: string; // e.g. '7128938475'
  bank_account_holder: string; // e.g. 'Pondok Pesantren Nurul Falah'
  qris_image_url?: string;
  notes?: string;
  updated_at: string;
  updated_by?: string;
}

export type SppPaymentStatus = 'pending' | 'verified' | 'rejected';

export interface SppPayment {
  id: string;
  student_id: string;
  student_name: string;
  student_number?: string;
  group_name?: string;
  month: number; // 1-12
  year: number; // e.g. 2026
  amount: number; // e.g. 120000
  payment_date: string; // YYYY-MM-DD
  proof_image_url: string; // image url or base64 data url
  notes?: string;
  status: SppPaymentStatus;
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_at: string;
  updated_at?: string;
}

export type TransactionType = 'income' | 'expense';

export interface FinancialTransaction {
  id: string;
  type: TransactionType;
  category: string;
  title: string;
  amount: number;
  transaction_date: string; // YYYY-MM-DD
  description?: string;
  proof_image_url?: string;
  created_by?: string;
  created_by_name?: string;
  spp_payment_id?: string;
  created_at: string;
}

export interface PiketReport {
  id: string;
  taskKey: string; // Unik per tanggal + kategori + bagian, misal: 'kebersihan-2026-12-14-KM Atas Utara'
  dateStr: string; // YYYY-MM-DD
  category: 'kebersihan' | 'ubudiyah';
  bagian: string;
  studentId: string;
  studentName: string;
  studentNickname?: string;
  photoUrl?: string; // URL foto bukti kamera belakang (wajib untuk kebersihan)
  note?: string;
  status: 'selesai' | 'ditolak';
  submittedAt: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewNote?: string;
}
