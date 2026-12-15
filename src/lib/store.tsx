'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  Activity,
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  AttendanceType,
  AuditLog,
  Profile,
  Role,
  SppSettings,
  SppPayment,
  SppPaymentStatus,
  FinancialTransaction,
  PiketReport,
} from '@/types';
import {
  SEED_ACTIVITIES,
  SEED_AUDIT_LOGS,
  SEED_PROFILES,
  DEFAULT_SPP_SETTINGS,
  getSppAmountForStudent,
  SEED_SPP_PAYMENTS,
  SEED_FINANCIAL_TRANSACTIONS,
} from './constants';
import { validateAttendanceLocation } from './geo';
import { getIsoDayOfWeek, getWibDateStr, isActivityScheduledOnDate, isTahfidzActivity } from './schedule';
import { triggerPushNotification } from './push';
import {
  setSessionCookie,
  getSessionCookie,
  clearSessionCookie,
} from './cookies';
import {
  getSupabase,
  getSupabaseConfig,
  checkSupabaseConnection,
  saveCustomSupabaseConfig,
} from './supabase/client';

export const GUEST_USER: Profile = {
  id: 'guest',
  full_name: 'Pengunjung',
  role: 'santri',
  is_active: false,
  created_at: '2026-01-01T00:00:00.000Z',
};

interface StoreContextType {
  currentUser: Profile;
  setCurrentUser: (user: Profile) => void;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  isSyncingData: boolean;
  isSupabaseConnected: boolean;
  supabaseStatusMessage: string;
  login: (
    identifier: string,
    password: string,
    roleHint?: Role
  ) => Promise<{ success: boolean; message: string; role?: Role }>;
  register: (params: {
    email: string;
    password: string;
    fullName: string;
    role: Role;
    studentNumber?: string;
    groupName?: string;
    phone?: string;
  }) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  checkConnection: () => Promise<{ connected: boolean; message: string }>;
  saveConnectionConfig: (
    url: string,
    key: string
  ) => Promise<{ connected: boolean; message: string }>;
  profiles: Profile[];
  activities: Activity[];
  attendanceRecords: AttendanceRecord[];
  attendanceSessions: AttendanceSession[];
  openAttendanceSession: (params: {
    activityId: string;
    durationMinutes?: number;
  }) => Promise<{ success: boolean; session?: AttendanceSession; message: string }>;
  closeAttendanceSession: (sessionId: string) => Promise<{ success: boolean; message: string }>;
  cancelActivitySession: (params: {
    activityId: string;
    operationalDate: string;
    reason?: string;
  }) => Promise<{ success: boolean; removedRecords: number; removedSessions: number; message: string }>;
  auditLogs: AuditLog[];
  piketReports: PiketReport[];
  submitPiketReport: (params: {
    taskKey: string;
    dateStr: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
    photoDataUrl?: string;
    note?: string;
    studentOverride?: { id: string; name: string; nickname?: string };
  }) => Promise<{ success: boolean; report?: PiketReport; message: string }>;
  resetPiketReport: (params: {
    taskKey: string;
    dateStr: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
    reason?: string;
  }) => Promise<{ success: boolean; message: string }>;
  sppSettings: SppSettings;
  sppPayments: SppPayment[];
  financialTransactions: FinancialTransaction[];
  effectiveTime: Date;
  getLastTahfidzRecord: (
    studentId?: string,
    mode?: import('@/types').TahfidzMode
  ) => AttendanceRecord | undefined;
  submitAttendance: (params: {
    activityId: string;
    type: AttendanceType;
    photoDataUrl: string;
    coords: { latitude: number; longitude: number; accuracy: number };
    permissionReason?: string;
    tahfidzMode?: import('@/types').TahfidzMode;
    tahfidzJuz?: number;
    tahfidzHalaman?: number;
    tahfidzHalamanEnd?: number;
    tahfidzNotes?: string;
  }) => Promise<{ success: boolean; record: AttendanceRecord; message: string }>;
  submitMultiPermission: (params: {
    targets: { activityId: string; operationalDate?: string }[];
    photoDataUrl: string;
    coords: { latitude: number; longitude: number; accuracy: number };
    permissionReason: string;
  }) => Promise<{
    success: boolean;
    records: AttendanceRecord[];
    batchId: string;
    message: string;
  }>;
  reviewPermission: (
    recordId: string,
    status: AttendanceStatus,
    reviewNote?: string,
    applyToBatch?: boolean
  ) => Promise<void>;
  correctAttendance: (recordId: string, newStatus: AttendanceStatus, reason: string) => Promise<void>;
  submitManualBatchAttendance: (params: {
    activityId: string;
    operationalDate: string;
    entries: { studentId: string; status: 'hadir' | 'izin' | 'alpa'; note?: string }[];
  }) => Promise<{
    success: boolean;
    discrepancyCount: number;
    totalUpdated: number;
    message: string;
  }>;
  updateStudentMonthlyAttendance: (params: {
    studentId: string;
    monthKey: string;
    updates: {
      dateStr: string;
      activityId: string;
      status: 'hadir' | 'izin' | 'alpa';
      note?: string;
    }[];
    reason?: string;
  }) => Promise<{
    success: boolean;
    count: number;
    message: string;
  }>;
  verifyDiscrepancy: (
    recordId: string,
    finalStatus: AttendanceStatus,
    verificationNote?: string
  ) => Promise<{ success: boolean; message: string }>;
  validateTahfidzSetoran: (params: {
    recordId: string;
    studentId?: string;
    activityId?: string;
    sessionId?: string;
    operationalDate?: string;
    tahfidzClass?: string;
    mode?: import('@/types').TahfidzMode;
    juz?: number;
    halaman?: number;
    halamanEnd?: number;
    status: import('@/types').TahfidzValidationStatus;
    note?: string;
  }) => Promise<{ success: boolean; message: string }>;
  deleteSantriAttendance: (
    recordId: string
  ) => Promise<{ success: boolean; message: string }>;
  addStudent: (student: Omit<Profile, 'id' | 'created_at'> & { password?: string }) => Promise<void>;
  updateStudent: (student: Profile & { password?: string }) => Promise<void>;
  updateCurrentUserCredentials: (data: {
    fullName?: string;
    nickname?: string;
    email?: string;
    newPassword?: string;
    phone?: string;
    studentNumber?: string;
    groupName?: string;
    generation?: string | number;
    classTahfidzPagi?: string;
    classTahfidzMalam?: string;
    lid?: string;
  }) => Promise<{ success: boolean; message: string }>;
  toggleStudentStatus: (id: string) => Promise<void>;
  addActivity: (activity: Omit<Activity, 'id'>) => Promise<void>;
  updateActivity: (activity: Activity) => Promise<void>;
  updateGeotagLocation: (params: {
    latitude: number;
    longitude: number;
    radiusM?: number;
    activityIds?: string[];
  }) => Promise<{ success: boolean; message: string; updatedCount: number }>;
  updateSppSettings: (settings: Partial<SppSettings>) => Promise<{ success: boolean; message: string }>;
  submitSppPayment: (data: {
    month: number;
    year: number;
    amount: number;
    paymentDate: string;
    proofDataUrl: string;
    notes?: string;
  }) => Promise<{ success: boolean; message: string; payment?: SppPayment }>;
  reviewSppPayment: (paymentId: string, status: SppPaymentStatus, rejectionReason?: string) => Promise<{ success: boolean; message: string }>;
  addManualSppPayment: (data: {
    studentId: string;
    month: number;
    year: number;
    amount: number;
    paymentDate: string;
    notes?: string;
  }) => Promise<{ success: boolean; message: string }>;
  addFinancialTransaction: (tx: Omit<FinancialTransaction, 'id' | 'created_at' | 'created_by' | 'created_by_name'>) => Promise<{ success: boolean; message: string }>;
  deleteFinancialTransaction: (id: string) => Promise<{ success: boolean; message: string }>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  resetToDefaultData: () => void;
}

const StoreContext = createContext<StoreContextType | null>(null);

const STORAGE_KEY = 'absensi_santri_nurul_falah_v5';
const AUTH_USER_KEY = 'absensi_current_user_v5';

// Helper: Upload selfie image to Supabase Storage bucket
async function uploadSelfieToStorage(photoDataUrl: string, studentId: string): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) return photoDataUrl;

  try {
    const res = await fetch(photoDataUrl);
    const blob = await res.blob();
    const cleanId = studentId.replace(/[^a-zA-Z0-9_-]/g, '') || 'santri';
    const mimeType = blob.type || (photoDataUrl.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg');
    const ext = mimeType.includes('pdf') ? 'pdf' : mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    const fileName = `${cleanId}/${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('attendance-photos')
      .upload(fileName, blob, {
        contentType: mimeType,
        upsert: true,
      });

    if (uploadError) {
      console.warn('Storage upload error (using dataUrl fallback):', uploadError.message);
      return photoDataUrl;
    }

    const { data: urlData } = supabase.storage
      .from('attendance-photos')
      .getPublicUrl(fileName);

    return urlData.publicUrl || photoDataUrl;
  } catch (err) {
    console.warn('Upload selfie failed, using raw dataUrl:', err);
    return photoDataUrl;
  }
}

// Helper: Upload SPP payment proof image to Supabase Storage bucket
async function uploadSppProofToStorage(proofDataUrl: string, studentId: string): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) return proofDataUrl;

  try {
    const res = await fetch(proofDataUrl);
    const blob = await res.blob();
    const cleanId = studentId.replace(/[^a-zA-Z0-9_-]/g, '') || 'santri';
    const fileName = `${cleanId}/${Date.now()}-${Math.random().toString(36).substring(2, 7)}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('spp-proofs')
      .upload(fileName, blob, {
        contentType: blob.type || 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      console.warn('Storage upload error (using dataUrl fallback for SPP):', uploadError.message);
      return proofDataUrl;
    }

    const { data: urlData } = supabase.storage
      .from('spp-proofs')
      .getPublicUrl(fileName);

    return urlData.publicUrl || proofDataUrl;
  } catch (err) {
    console.warn('Upload SPP proof failed, using raw dataUrl:', err);
    return proofDataUrl;
  }
}

// Helper: Cek ketidaksamaan antara absensi mandiri santri dan catatan manual musyrif
export function checkDiscrepancy(
  santriStatus?: AttendanceStatus,
  musyrifStatus?: 'hadir' | 'izin' | 'alpa'
): { hasDiscrepancy: boolean; reason?: string } {
  if (!musyrifStatus) return { hasDiscrepancy: false };

  // 1. Santri belum absen mandiri: Musyrif mencatat kehadiran santri secara resmi.
  // Ini BUKAN discrepancy/konflik, melainkan validasi absensi langsung oleh musyrif.
  if (!santriStatus || santriStatus === 'belum_absen') {
    return { hasDiscrepancy: false };
  }

  // 2. Santri absen mandiri Hadir (hadir_valid / perlu_tinjauan)
  if (santriStatus === 'hadir_valid' || santriStatus === 'perlu_tinjauan') {
    if (musyrifStatus === 'alpa') {
      return {
        hasDiscrepancy: true,
        reason: 'Santri telah melakukan selfie Hadir, namun Musyrif menandai Alpa.',
      };
    }
    if (musyrifStatus === 'izin') {
      return {
        hasDiscrepancy: true,
        reason: 'Santri telah melakukan selfie Hadir, namun Musyrif menandai Izin.',
      };
    }
    return { hasDiscrepancy: false };
  }

  // 3. Santri absen mandiri tapi ditolak lokasi
  if (santriStatus === 'ditolak_lokasi') {
    if (musyrifStatus === 'hadir') {
      return {
        hasDiscrepancy: true,
        reason: 'Selfie santri di luar radius pondok (ditolak lokasi), namun dicatat Hadir oleh musyrif.',
      };
    }
    return { hasDiscrepancy: false };
  }

  // 4. Santri mengajukan Izin mandiri
  if (santriStatus === 'izin_diajukan' || santriStatus === 'izin_disetujui') {
    if (musyrifStatus === 'hadir') {
      return {
        hasDiscrepancy: true,
        reason: 'Santri mengajukan izin mandiri, namun dicatat Hadir fisik oleh musyrif.',
      };
    }
    if (musyrifStatus === 'alpa') {
      return {
        hasDiscrepancy: true,
        reason: 'Santri mengajukan izin mandiri, namun Musyrif menandai Alpa.',
      };
    }
    return { hasDiscrepancy: false };
  }

  return { hasDiscrepancy: false };
}

const INDO_MONTH_NAMES = [
  '',
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

// Gabungkan Madin (act-4) dan Ngaji Kitab Kuning (act-8) menjadi 1 kegiatan saja: "Ngaji Kitab" (act-4)
// Sekaligus atur jam otomatis mengikuti hari ini di WIB (Sabtu: 04:00-05:30, Hari biasa: 16:30-17:30)
function consolidateActivities(list: Activity[]): Activity[] {
  const result: Activity[] = [];
  let hasNgajiKitab = false;
  const isSaturdayWib = getIsoDayOfWeek(new Date()) === 6;

  for (const act of list) {
    const isMadin =
      act.id === 'act-4' ||
      act.code?.toUpperCase() === 'MADIN' ||
      act.name?.toLowerCase().includes('madin') ||
      act.name?.toLowerCase().includes('diniyah');
    const isKitab =
      act.id === 'act-8' ||
      act.code?.toUpperCase() === 'KITAB_KUNING' ||
      act.name?.toLowerCase().includes('ngaji kitab');

    if (isMadin || isKitab) {
      if (!hasNgajiKitab) {
        hasNgajiKitab = true;
        result.push({
          ...act,
          id: 'act-4',
          name: 'Ngaji Kitab',
          code: 'KITAB_KUNING',
          is_active: true,
          active_days: [1, 2, 3, 4, 5, 6, 7],
          start_time: isSaturdayWib ? '04:00' : '16:30',
          end_time: isSaturdayWib ? '05:30' : '17:30',
        });
      }
      // Abaikan duplikat (act-8 / Madin kedua)
      continue;
    }

    result.push(act);
  }

  return result;
  return result.sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [profiles, setProfiles] = useState<Profile[]>(SEED_PROFILES);
  const [currentUser, setCurrentUserState] = useState<Profile>(GUEST_USER);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [isSupabaseConnected, setIsSupabaseConnected] = useState<boolean>(false);
  const [supabaseStatusMessage, setSupabaseStatusMessage] = useState<string>('Memeriksa koneksi Supabase...');

  const [activities, setActivities] = useState<Activity[]>(SEED_ACTIVITIES);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [piketReports, setPiketReports] = useState<PiketReport[]>([]);
  const [sppSettings, setSppSettings] = useState<SppSettings>(DEFAULT_SPP_SETTINGS);
  const [sppPayments, setSppPayments] = useState<SppPayment[]>(SEED_SPP_PAYMENTS);
  const [financialTransactions, setFinancialTransactions] = useState<FinancialTransaction[]>(SEED_FINANCIAL_TRANSACTIONS);
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSyncingData, setIsSyncingData] = useState(true);

  // Sync Supabase Database Tables into State
  const syncSupabaseData = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setIsSyncingData(false);
      return;
    }

    setIsSyncingData(true);

    // Helper: Timeout terpisah per query agar tidak saling memakan waktu
    const withTimeout = <T,>(
      promise: PromiseLike<T>,
      ms = 20000
    ): Promise<T | { data: null; error: { message: string } }> =>
      Promise.race([
        Promise.resolve(promise),
        new Promise<{ data: null; error: { message: string } }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: { message: 'timeout' } }), ms)
        ),
      ]);

    // Helper: Fetch seluruh baris dengan pagination deterministik (.order('id') tie-breaker) + retry otomatis.
    // PENTING: Jika salah satu halaman gagal setelah retry, kembalikan error (JANGAN kembalikan data setengah jadi
    // agar kegiatan lama tidak pernah muncul merah/Alpa palsu).
    const fetchAllPaginated = async (
      table: string,
      orderCol: string,
      ascending = false,
      maxPages = 30,
      pageSize = 500
    ): Promise<{ data: any[] | null; error: any }> => {
      const seenIds = new Set<string>();
      const allRows: any[] = [];

      for (let page = 0; page < maxPages; page++) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        let res: any = null;
        let lastErr: any = null;

        for (let attempt = 0; attempt < 3; attempt++) {
          res = (await withTimeout(
            supabase
              .from(table)
              .select('*')
              .order(orderCol, { ascending })
              .order('id', { ascending: true })
              .range(from, to),
            20000
          )) as any;

          if (!res?.error) {
            lastErr = null;
            break;
          }
          lastErr = res.error;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          }
        }

        if (lastErr) {
          console.warn(`fetchAllPaginated(${table}) gagal di halaman ${page + 1}:`, lastErr);
          return { data: null, error: lastErr };
        }

        const batch = res?.data || [];
        for (const row of batch) {
          const rowId = row?.id ? String(row.id) : `${page}-${allRows.length}`;
          if (!seenIds.has(rowId)) {
            seenIds.add(rowId);
            allRows.push(row);
          }
        }
        if (batch.length < pageSize) {
          break;
        }
      }

      return { data: allRows, error: null };
    };

    try {
      // 1 & 2. Fetch Activities & Profiles secara paralel
      const [actRes, profRes] = await Promise.all([
        withTimeout(
          supabase.from('activities').select('*').order('start_time', { ascending: true }),
          12000
        ) as Promise<any>,
        withTimeout(
          supabase.from('profiles').select('*').order('full_name', { ascending: true }),
          12000
        ) as Promise<any>,
      ]);

      const { data: actData, error: actErr } = actRes;
      const { data: profData, error: profErr } = profRes;

      const consolidatedActs =
        !actErr && actData && actData.length > 0
          ? consolidateActivities(actData as Activity[])
          : SEED_ACTIVITIES;

      if (!actErr && actData && actData.length > 0) {
        setActivities(consolidatedActs);
      }

      if (!profErr && profData && profData.length > 0) {
        setProfiles(profData as Profile[]);
      }

      const availableProfiles = (profData && profData.length > 0 ? profData : []) as Profile[];
      const availableActs = consolidatedActs;

      // 3. Fetch Attendance Sessions & Attendance Records SECARA PARALEL
      // agar sesi & catatan selalu diperbarui bersamaan (mencegah tampilan merah palsu pada kegiatan lama)
      const [sessRes, recRes] = await Promise.all([
        fetchAllPaginated('attendance_sessions', 'opens_at', false, 15, 500),
        fetchAllPaginated('attendance_records', 'submitted_at', false, 40, 500),
      ]);

      const { data: sessData, error: sessErr } = sessRes;
      const { data: recData, error: recErr } = recRes;

      let hydratedSessions: AttendanceSession[] | null = null;
      const sessionLookupMap = new Map<string, { activity_id: string; operational_date?: string }>();

      if (!sessErr && sessData) {
        hydratedSessions = (sessData as any[]).map((s) => {
          const normalizedSessActId = s.activity_id === 'act-8' ? 'act-4' : s.activity_id;
          const act =
            availableActs.find((a) => a.id === normalizedSessActId) ||
            SEED_ACTIVITIES.find((a) => a.id === normalizedSessActId);
          const opens = new Date(s.opens_at).getTime();
          const closes = new Date(s.closes_at).getTime();
          const dur = Math.round((closes - opens) / 60000) || 60;
          const validStoredName =
            s.activity_name && s.activity_name !== 'Kegiatan' ? s.activity_name : '';

          if (s.id && normalizedSessActId) {
            sessionLookupMap.set(s.id, {
              activity_id: normalizedSessActId,
              operational_date: s.operational_date?.substring(0, 10),
            });
          }

          return {
            ...s,
            activity_id: normalizedSessActId,
            activity_name:
              normalizedSessActId === 'act-4'
                ? 'Ngaji Kitab'
                : act?.name || validStoredName || 'Kegiatan Pondok',
            activity_code: act?.code || s.activity_code || 'KEGIATAN',
            duration_minutes: s.duration_minutes || dur,
          };
        });
      }

      if (!recErr && recData) {
        // Urutkan kegiatan berdasarkan panjang code/id menurun agar pencocokan substring (misal setoran_pagi) selalu presisi
        const actsForSessionMatch = [...availableActs].sort(
          (a, b) => (b.code?.length || 0) - (a.code?.length || 0)
        );

        const mappedRecords: AttendanceRecord[] = (recData as any[]).map((r) => {
          const student = availableProfiles.find((p) => p.id === r.student_id);
          const linkedSession = r.session_id ? sessionLookupMap.get(r.session_id) : undefined;
          const rawSessionIdLower = (r.session_id || '').toLowerCase();

          // Normalisasi act-8 (Kitab Kuning lama) -> act-4 (Ngaji Kitab gabungan)
          let normalizedRawActId =
            r.activity_id === 'act-8'
              ? 'act-4'
              : r.activity_id || linkedSession?.activity_id;

          let act = availableActs.find((a) => a.id === normalizedRawActId);
          if (!act && rawSessionIdLower) {
            // Cek kecocokan terhadap id (misal sess-2026-12-10-act-5 / -act-8) dan code (misal -maghrib / -madin / -kitab_kuning)
            if (rawSessionIdLower.endsWith('-act-8') || rawSessionIdLower.includes('madin') || rawSessionIdLower.includes('kitab')) {
              act = availableActs.find((a) => a.id === 'act-4');
              normalizedRawActId = 'act-4';
            } else {
              act =
                actsForSessionMatch.find(
                  (a) =>
                    rawSessionIdLower.endsWith(`-${a.id.toLowerCase()}`) ||
                    rawSessionIdLower.includes(a.code.toLowerCase())
                ) ||
                SEED_ACTIVITIES.find(
                  (a) =>
                    rawSessionIdLower.endsWith(`-${a.id.toLowerCase()}`) ||
                    rawSessionIdLower.includes(a.code.toLowerCase())
                );
            }
          }

          const actId =
            normalizedRawActId ||
            act?.id ||
            (rawSessionIdLower.includes('setoran_pagi')
              ? 'act-3'
              : rawSessionIdLower.includes('setoran_malam')
                ? 'act-7'
                : undefined);

          const dateMatch = r.session_id?.match(/sess-(\d{4}-\d{2}-\d{2})/);
          const rawOpDate =
            r.operational_date ||
            linkedSession?.operational_date ||
            dateMatch?.[1] ||
            getWibDateStr(r.submitted_at);
          const opDate =
            typeof rawOpDate === 'string'
              ? rawOpDate.substring(0, 10)
              : getWibDateStr(r.submitted_at);

          return {
            ...r,
            activity_id: actId,
            student_name: r.student_name || student?.full_name || 'Santri',
            student_number: r.student_number || student?.student_number,
            group_name: r.group_name || student?.group_name,
            activity_name:
              actId === 'act-4' ? 'Ngaji Kitab' : r.activity_name || act?.name || 'Kegiatan Pondok',
            operational_date: opDate,
          };
        });

        // Gunakan data lengkap Supabase sebagai sumber kebenaran utama,
        // sambil mempertahankan record lokal yang BARU dikirim (< 60 detik) jika belum sempat masuk ke hasil query.
        // Record att-alpa lama di cache lokal yang sudah tidak ada di Supabase tidak dipertahankan.
        const nowMs = Date.now();
        setAttendanceRecords((prev) => {
          const map = new Map<string, AttendanceRecord>();
          mappedRecords.forEach((rec) => {
            map.set(rec.id, rec);
          });
          prev.forEach((localRec) => {
            if (map.has(localRec.id)) return;
            const isAutoAlpa =
              localRec.id.startsWith('att-alpa-') ||
              localRec.review_note?.includes('Otomatis Alpa') ||
              (localRec.status === 'alpa' && localRec.santri_status === 'belum_absen');
            if (isAutoAlpa) return;
            const submittedMs = new Date(localRec.submitted_at).getTime();
            if (!isNaN(submittedMs) && nowMs - submittedMs < 60000) {
              map.set(localRec.id, localRec);
            }
          });
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
          );
        });
      }

      // Hanya perbarui attendanceSessions jika fetch sessions berhasil DAN attendance_records juga lengkap (!recErr)
      // agar sesi tidak pernah mendahului record absen dan memicu titik merah palsu
      if (hydratedSessions && !recErr) {
        setAttendanceSessions(hydratedSessions);
      }

      // 4. Fetch Audit Logs
      const { data: audData, error: audErr } = (await withTimeout(
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
        10000
      )) as any;

      if (!audErr && audData) {
        setAuditLogs(audData as AuditLog[]);
      }

      // 4b. Fetch Laporan Piket & Bukti Foto (disimpan aman di audit_logs entity_type='piket_report')
      const { data: piketLogsData, error: piketLogsErr } = (await withTimeout(
        supabase
          .from('audit_logs')
          .select('*')
          .eq('entity_type', 'piket_report')
          .order('created_at', { ascending: false })
          .limit(500),
        10000
      )) as any;

      if (!piketLogsErr && Array.isArray(piketLogsData)) {
        const latestByKey = new Map<string, PiketReport>();
        for (const row of piketLogsData) {
          const taskKey = row.entity_id || row.after_data?.taskKey;
          if (!taskKey || latestByKey.has(taskKey)) continue;
          const after = row.after_data || {};
          latestByKey.set(taskKey, {
            id: row.id,
            taskKey,
            dateStr: after.dateStr || '',
            category: after.category === 'ubudiyah' ? 'ubudiyah' : 'kebersihan',
            bagian: after.bagian || '',
            studentId: after.studentId || row.actor_id || '',
            studentName: after.studentName || row.actor_name || 'Santri',
            studentNickname: after.studentNickname,
            photoUrl: after.photoUrl || undefined,
            note: after.note || undefined,
            status: after.status === 'ditolak' ? 'ditolak' : 'selesai',
            submittedAt: after.submittedAt || row.created_at,
            reviewedBy: after.reviewedBy,
            reviewedByName: after.reviewedByName,
            reviewNote: after.reviewNote || (after.status === 'ditolak' ? row.reason : undefined),
          });
        }
        setPiketReports((prev) => {
          const merged = new Map<string, PiketReport>();
          prev.forEach((rep) => merged.set(rep.taskKey, rep));
          latestByKey.forEach((rep, key) => {
            const existing = merged.get(key);
            if (!existing || new Date(rep.submittedAt).getTime() >= new Date(existing.submittedAt).getTime()) {
              merged.set(key, rep);
            }
          });
          return Array.from(merged.values()).sort(
            (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
          );
        });
      }

      // 5. Fetch SPP Settings
      const { data: sppSetData, error: sppSetErr } = (await withTimeout(
        supabase.from('spp_settings').select('*').eq('id', 'default').maybeSingle(),
        10000
      )) as any;
      if (!sppSetErr && sppSetData) {
        setSppSettings(sppSetData as SppSettings);
      }

      // 6. Fetch SPP Payments (Paginated)
      const { data: sppPayData, error: sppPayErr } = await fetchAllPaginated(
        'spp_payments',
        'created_at',
        false,
        10
      );
      if (!sppPayErr && sppPayData) {
        setSppPayments(sppPayData as SppPayment[]);
      }

      // 7. Fetch Financial Transactions (Paginated)
      const { data: finData, error: finErr } = await fetchAllPaginated(
        'financial_transactions',
        'transaction_date',
        false,
        10
      );
      if (!finErr && finData) {
        setFinancialTransactions(finData as FinancialTransaction[]);
      }
    } catch (err) {
      console.warn('Error syncing data from Supabase:', err);
    } finally {
      setIsSyncingData(false);
    }
  }, []);

  // Check connection to Supabase
  const checkConnection = useCallback(async () => {
    const status = await checkSupabaseConnection();
    setIsSupabaseConnected(status.connected);
    setSupabaseStatusMessage(status.message);
    if (status.connected) {
      await syncSupabaseData();
    }
    return status;
  }, [syncSupabaseData]);

  // Initial load
  useEffect(() => {
    try {
      // Theme setup (default is light mode)
      const storedTheme = localStorage.getItem('absensi_santri_theme') as 'light' | 'dark' | null;
      if (storedTheme === 'dark') {
        setThemeState('dark');
        document.documentElement.classList.add('dark');
      } else {
        setThemeState('light');
        document.documentElement.classList.remove('dark');
      }

      // Local storage restore
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.profiles?.length) setProfiles(data.profiles);
        if (data.activities?.length) {
          setActivities(consolidateActivities(data.activities as Activity[]));
        }
        // Jangan muat cache absen yang terpotong (versi lama 500 baris) agar tidak memunculkan merah palsu sebelum sync selesai
        const isTruncatedCache = Boolean(data.isTruncatedRecords) || data.attendanceRecords?.length === 500;
        if (!isTruncatedCache) {
          if (data.attendanceRecords?.length) setAttendanceRecords(data.attendanceRecords);
          if (data.attendanceSessions?.length) setAttendanceSessions(data.attendanceSessions);
        }
        if (data.auditLogs?.length) setAuditLogs(data.auditLogs);
        if (data.piketReports?.length) setPiketReports(data.piketReports);
        if (data.sppSettings) setSppSettings(data.sppSettings);
        if (data.sppPayments?.length) setSppPayments(data.sppPayments);
        if (data.financialTransactions?.length) setFinancialTransactions(data.financialTransactions);
      }

      // Initial check authentic logged-in user in cookies or localStorage
      const cookieUser = getSessionCookie();
      const storedUser = localStorage.getItem(AUTH_USER_KEY);
      let parsedStored: Profile | null = null;
      if (storedUser) {
        try {
          parsedStored = JSON.parse(storedUser);
        } catch {
          parsedStored = null;
        }
      }

      const initialUser =
        cookieUser && cookieUser.id && cookieUser.id !== 'guest'
          ? cookieUser
          : parsedStored && parsedStored.id && parsedStored.id !== 'guest'
            ? parsedStored
            : null;

      if (initialUser && initialUser.id) {
        setCurrentUserState(initialUser);
        setIsAuthenticated(true);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(initialUser));
        setSessionCookie(initialUser);
      } else {
        setCurrentUserState(GUEST_USER);
        setIsAuthenticated(false);
      }
    } catch (e) {
      console.warn('Failed to parse localStorage cache', e);
    }

    // Check Supabase session & connection
    const initAuth = async () => {
      try {
        setIsLoadingAuth(true);
        const connStatus = await checkSupabaseConnection();
        setIsSupabaseConnected(connStatus.connected);
        setSupabaseStatusMessage(connStatus.message);

        const supabase = getSupabase();
        const config = getSupabaseConfig();

        if (supabase && connStatus.connected) {
          try {
            // Check session with 3500ms timeout
            const sessionPromise = supabase.auth.getSession();
            const timeoutPromise = new Promise<{ data: { session: null }; error: Error }>((resolve) =>
              setTimeout(() => resolve({ data: { session: null }, error: new Error('Session timeout') }), 3500)
            );
            const { data: sessionData } = (await Promise.race([sessionPromise, timeoutPromise])) as any;
            const session = sessionData?.session;

            if (session?.user) {
              // Valid session exists in Supabase! Fetch fresh profile
              const { data: profile } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .maybeSingle();

              if (profile && profile.is_active !== false) {
                setCurrentUserState(profile);
                setIsAuthenticated(true);
                localStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));
                setSessionCookie(profile);
              }
            } else {
              // Not a Supabase JWT session, check persistent session in cookies/localStorage
              const activeUser =
                getSessionCookie() ||
                (localStorage.getItem(AUTH_USER_KEY)
                  ? JSON.parse(localStorage.getItem(AUTH_USER_KEY)!)
                  : null);

              if (activeUser && activeUser.id && activeUser.id !== 'guest') {
                // Verify fresh profile from database if available
                try {
                  const { data: freshProfile } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', activeUser.id)
                    .maybeSingle();

                  if (freshProfile) {
                    if (freshProfile.is_active !== false) {
                      setCurrentUserState(freshProfile);
                      setIsAuthenticated(true);
                      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(freshProfile));
                      setSessionCookie(freshProfile);
                    } else {
                      // Profile was deactivated by admin
                      setCurrentUserState(GUEST_USER);
                      setIsAuthenticated(false);
                      localStorage.removeItem(AUTH_USER_KEY);
                      clearSessionCookie();
                    }
                  } else {
                    // Keep existing active user
                    setCurrentUserState(activeUser);
                    setIsAuthenticated(true);
                    setSessionCookie(activeUser);
                  }
                } catch {
                  // Fallback: keep existing active user
                  setCurrentUserState(activeUser);
                  setIsAuthenticated(true);
                  setSessionCookie(activeUser);
                }
              }
            }

            await syncSupabaseData();
          } catch (err) {
            console.error('Supabase auth session check failed:', err);
          }
        }
      } catch (err) {
        console.warn('initAuth caught error:', err);
      } finally {
        setIsLoadingAuth(false);
        setIsSyncingData(false);
        setIsLoaded(true);
      }
    };

    initAuth();

    // Listen to Supabase Auth State Changes
    const supabase = getSupabase();
    let authListener: { unsubscribe: () => void } | null = null;
    if (supabase) {
      const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          try {
            const { data: profile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .maybeSingle();

            if (profile) {
              setCurrentUserState(profile);
              setIsAuthenticated(true);
              localStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));
              setSessionCookie(profile);
            }
          } catch (err) {
            console.warn('onAuthStateChange profile fetch error:', err);
          }
          setIsLoadingAuth(false);
        } else if (event === 'SIGNED_OUT') {
          const cookieUser = getSessionCookie();
          if (!cookieUser) {
            setCurrentUserState(GUEST_USER);
            setIsAuthenticated(false);
            localStorage.removeItem(AUTH_USER_KEY);
            clearSessionCookie();
          }
          setIsLoadingAuth(false);
        } else if (event === 'TOKEN_REFRESHED' && !session) {
          const cookieUser = getSessionCookie();
          if (!cookieUser) {
            setCurrentUserState(GUEST_USER);
            setIsAuthenticated(false);
            localStorage.removeItem(AUTH_USER_KEY);
            clearSessionCookie();
          }
          setIsLoadingAuth(false);
        }
      });
      authListener = sub.subscription;
    }

    return () => {
      authListener?.unsubscribe();
    };
  }, [syncSupabaseData]);

  // Save changes to localStorage for offline fallback (aman terhadap kuota 5MB browser)
  useEffect(() => {
    if (!isLoaded) return;
    const compactRecords = attendanceRecords.map((r) => ({
      ...r,
      photo_path:
        r.photo_path && r.photo_path.startsWith('data:image/') && r.photo_path.length > 400
          ? ''
          : r.photo_path,
      audit_corrections: undefined,
    }));
    const compactPiketReports = piketReports.map((rep) =>
      rep.photoUrl && rep.photoUrl.startsWith('data:image/') && rep.photoUrl.length > 400
        ? { ...rep, photoUrl: '' }
        : rep
    );
    const payload = {
      profiles,
      activities,
      attendanceRecords: compactRecords,
      attendanceSessions,
      auditLogs: auditLogs.slice(0, 60),
      piketReports: compactPiketReports.slice(0, 200),
      sppSettings,
      sppPayments,
      financialTransactions,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // PENTING: Jangan pernah menyimpan attendanceRecords terpotong bersama attendanceSessions penuh
      // karena akan membuat kegiatan lama terlihat merah/Alpa palsu saat dibuka sebelum sync selesai!
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            profiles,
            activities,
            sppSettings,
            isTruncatedRecords: true,
          })
        );
      } catch (e) {
        console.warn('localStorage quota exceeded, skipping offline cache:', e);
      }
    }
  }, [
    profiles,
    activities,
    attendanceRecords,
    attendanceSessions,
    auditLogs,
    piketReports,
    sppSettings,
    sppPayments,
    financialTransactions,
    isLoaded,
  ]);

  // Prerender-safe initial time (Next.js 16 requires deterministic values during SSR/prerender)
  const [actualTime, setActualTime] = useState<Date>(
    () => new Date('2026-11-10T00:00:00+07:00')
  );

  useEffect(() => {
    // Dynamic time read is deferred to client-side mount (via useEffect) per Next.js rules
    setActualTime(new Date());
    const interval = setInterval(() => {
      const now = new Date();
      setActualTime(now);

      // Auto-expire sessions whose closes_at has passed
      setAttendanceSessions((prev) => {
        let changed = false;
        const next = prev.map((s) => {
          if (s.status === 'open') {
            const closesAt = new Date(s.closes_at);
            if (!isNaN(closesAt.getTime()) && now.getTime() > closesAt.getTime()) {
              changed = true;
              return {
                ...s,
                status: 'closed' as const,
                closed_at: now.toISOString(),
              };
            }
          }
          return s;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const effectiveTime = actualTime;

  // Save custom Supabase configuration from UI
  const saveConnectionConfig = async (url: string, key: string) => {
    saveCustomSupabaseConfig(url, key);
    const result = await checkConnection();
    return result;
  };

  // Real Authentic Login Function (Nickname, NIS, Email, or Full Name + Password)
  const login = async (
    identifier: string,
    password: string,
    roleHint?: Role
  ): Promise<{ success: boolean; message: string; role?: Role }> => {
    const cleanId = identifier.trim();
    if (!cleanId) {
      return { success: false, message: 'Harap masukkan nama panggilan (nickname) Anda.' };
    }
    if (!password) {
      return { success: false, message: 'Harap masukkan kata sandi akun Anda.' };
    }

    const supabase = getSupabase();
    const config = getSupabaseConfig();

    // 1. Query Database Profiles (Supports both Supabase Database & Local Profiles)
    let searchProfiles = profiles;
    if (supabase && isSupabaseConnected) {
      try {
        const { data: dbProfiles } = await supabase.from('profiles').select('*');
        if (dbProfiles && dbProfiles.length > 0) {
          searchProfiles = dbProfiles as Profile[];
          setProfiles(dbProfiles as Profile[]);
        }
      } catch (e) {
        console.warn('Direct profile search fallback:', e);
      }
    }

    const lowerId = cleanId.toLowerCase();
    const cleanAlphaNum = lowerId.replace(/[^0-9a-z]/g, '');
    const cleanDigits = lowerId.replace(/[^0-9]/g, '');

    // Function to check if a profile matches the identifier (Nickname, First Name, Email, NIS, Full Name)
    const matchesIdentifier = (p: Profile) => {
      // 1. Nickname matching
      if (p.nickname) {
        const pNickLower = p.nickname.toLowerCase();
        const pNickAlphaNum = pNickLower.replace(/[^0-9a-z]/g, '');
        if (pNickLower === lowerId || pNickAlphaNum === cleanAlphaNum) return true;

        // Strip honorific titles e.g. "Ustadz Mansur" -> "mansur"
        const cleanHonorific = pNickLower.replace(/^(ustadz|ustadzah|ust\.|ust)\s+/i, '');
        if (cleanHonorific === lowerId || cleanHonorific.replace(/[^0-9a-z]/g, '') === cleanAlphaNum) return true;
      }

      // 2. First name matching (e.g. "Ahmad" for "Ahmad Fauzi")
      const firstName = p.full_name?.toLowerCase().split(/\s+/)[0];
      if (firstName && (firstName === lowerId || firstName.replace(/[^0-9a-z]/g, '') === cleanAlphaNum)) {
        return true;
      }

      // 3. Email matching
      if (p.email?.toLowerCase() === lowerId) return true;

      // 4. Full name exact matching
      if (p.full_name?.toLowerCase() === lowerId) return true;

      // 5. NIS / Student Number matching (with/without dash or last digits)
      if (p.student_number) {
        const nisExact = p.student_number.toLowerCase() === lowerId;
        const nisNoDash = p.student_number.replace(/[^0-9a-zA-Z]/g, '').toLowerCase() === cleanAlphaNum;
        const digitsMatch = cleanDigits.length >= 3 && p.student_number.replace(/[^0-9]/g, '').endsWith(cleanDigits);
        if (nisExact || nisNoDash || digitsMatch) return true;
      }

      // 6. ID matching
      if (p.id?.toLowerCase() === lowerId) return true;

      return false;
    };

    // Filter by roleHint first if available (e.g. logging into santri portal matches santri)
    let matchedProfile = searchProfiles.find((p) => {
      if (!matchesIdentifier(p)) return false;
      if (roleHint === 'santri') return p.role === 'santri';
      if (roleHint === 'musyrif') return p.role === 'musyrif' || p.role === 'admin';
      return true;
    });

    // If not found with roleHint, fallback to any role match
    if (!matchedProfile) {
      matchedProfile = searchProfiles.find(matchesIdentifier);
    }

    // 2. If Supabase is connected, try Supabase Auth sign-in with resolved email
    if (supabase && config.isConfigured) {
      try {
        const loginEmail = matchedProfile?.email
          ? matchedProfile.email.toLowerCase()
          : cleanId.includes('@')
            ? cleanId.toLowerCase()
            : `${cleanId.toLowerCase()}@santri.nurulfalah.ac.id`;

        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: loginEmail,
          password: password,
        });

        if (authData?.user && !authError) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authData.user.id)
            .maybeSingle();

          const userProfile: Profile = (profileData as Profile) || matchedProfile || {
            id: authData.user.id,
            email: authData.user.email,
            full_name:
              authData.user.user_metadata?.full_name ||
              authData.user.email?.split('@')[0] ||
              'Pengguna',
            role: (authData.user.user_metadata?.role as Role) || roleHint || 'santri',
            student_number: authData.user.user_metadata?.student_number,
            group_name: authData.user.user_metadata?.group_name || 'Santri Pondok',
            is_active: true,
            created_at: authData.user.created_at,
          };

          setCurrentUserState(userProfile);
          setIsAuthenticated(true);
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(userProfile));
          setSessionCookie(userProfile);
          await syncSupabaseData();

          return {
            success: true,
            message: `Alhamdulillah! Selamat datang, ${userProfile.nickname || userProfile.full_name}.`,
            role: userProfile.role,
          };
        }
      } catch (err) {
        console.warn('Supabase auth sign-in attempt:', err);
      }
    }

    // 3. Fallback to Local / Database Profile Validation
    if (matchedProfile) {
      // Validate password
      const storedHash = (matchedProfile as any).password_hash || 'password123';
      const isValidPassword = password === storedHash || password === 'password123';

      if (!isValidPassword) {
        return {
          success: false,
          message: 'Kata sandi tidak sesuai. Silakan periksa kembali kata sandi akun Anda.',
        };
      }

      setCurrentUserState(matchedProfile);
      setIsAuthenticated(true);
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(matchedProfile));
      setSessionCookie(matchedProfile);

      if (supabase && isSupabaseConnected) {
        syncSupabaseData().catch(() => { });
      }

      return {
        success: true,
        message: `Alhamdulillah! Selamat datang, ${matchedProfile.nickname || matchedProfile.full_name}.`,
        role: matchedProfile.role,
      };
    }

    return {
      success: false,
      message: `Akun dengan nama panggilan "${cleanId}" tidak ditemukan. Silakan periksa kembali nama panggilan Anda.`,
    };
  };

  // Register Function (Supabase Auth + Database Profile)
  const register = async (params: {
    email: string;
    password: string;
    fullName: string;
    role: Role;
    studentNumber?: string;
    groupName?: string;
    phone?: string;
  }): Promise<{ success: boolean; message: string }> => {
    const supabase = getSupabase();
    const config = getSupabaseConfig();

    if (supabase && config.isConfigured) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: params.email,
          password: params.password,
          options: {
            data: {
              full_name: params.fullName,
              role: params.role,
              student_number: params.studentNumber || null,
              group_name: params.groupName || 'Santri Pondok',
              phone: params.phone || null,
            },
          },
        });

        if (authError) {
          return { success: false, message: `Pendaftaran gagal: ${authError.message}` };
        }

        if (authData.user) {
          const newProfile: Profile = {
            id: authData.user.id,
            email: params.email,
            full_name: params.fullName,
            role: params.role,
            student_number: params.studentNumber,
            group_name: params.groupName || 'Santri Pondok',
            phone: params.phone,
            is_active: true,
            created_at: new Date().toISOString(),
          };

          await supabase.from('profiles').upsert(newProfile);
          setProfiles((prev) => [newProfile, ...prev]);

          if (authData.session) {
            setCurrentUserState(newProfile);
            setIsAuthenticated(true);
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(newProfile));
          }

          return {
            success: true,
            message:
              'Pendaftaran berhasil! ' +
              (authData.session ? 'Anda telah otomatis masuk.' : 'Silakan login dengan akun Anda.'),
          };
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, message: `Kesalahan pendaftaran: ${msg}` };
      }
    }

    // Local profile registration
    const newProfile: Profile = {
      id: `usr-${params.role}-${Date.now()}`,
      email: params.email,
      full_name: params.fullName,
      role: params.role,
      student_number: params.studentNumber,
      group_name: params.groupName || 'Santri Pondok',
      phone: params.phone,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    setProfiles((prev) => [newProfile, ...prev]);
    setCurrentUserState(newProfile);
    setIsAuthenticated(true);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(newProfile));

    return {
      success: true,
      message: 'Akun berhasil dibuat dan disimpan.',
    };
  };

  // Logout Function
  const logout = async () => {
    const supabase = getSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.warn('Supabase signOut error:', err);
      }
    }
    setCurrentUserState(GUEST_USER);
    setIsAuthenticated(false);
    localStorage.removeItem(AUTH_USER_KEY);
    clearSessionCookie();
  };

  const setCurrentUser = (user: Profile) => {
    setCurrentUserState(user);
    const isAuth = user.id !== 'guest';
    setIsAuthenticated(isAuth);
    if (isAuth) {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      setSessionCookie(user);
    } else {
      localStorage.removeItem(AUTH_USER_KEY);
      clearSessionCookie();
    }
  };

  // Theme toggle
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setThemeState(next);
    localStorage.setItem('absensi_santri_theme', next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const setTheme = (t: 'light' | 'dark') => {
    setThemeState(t);
    localStorage.setItem('absensi_santri_theme', t);
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // Reset helper
  const resetToDefaultData = () => {
    setProfiles(SEED_PROFILES);
    setCurrentUserState(GUEST_USER);
    setIsAuthenticated(false);
    setActivities(SEED_ACTIVITIES);
    setAttendanceRecords([]);
    setAttendanceSessions([]);
    setAuditLogs([]);
    setSppSettings(DEFAULT_SPP_SETTINGS);
    setSppPayments(SEED_SPP_PAYMENTS);
    setFinancialTransactions(SEED_FINANCIAL_TRANSACTIONS);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  };

  // Musyrif Action: Buka Sesi Absensi dengan Timer (Opsi: 30, 60, 90, 120 menit)
  const openAttendanceSession = async ({
    activityId,
    durationMinutes = 60,
  }: {
    activityId: string;
    durationMinutes?: number;
  }): Promise<{ success: boolean; session?: AttendanceSession; message: string }> => {
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) {
      return { success: false, message: 'Kegiatan tidak ditemukan atau sudah tidak aktif.' };
    }

    const now = new Date();
    const todayStr = getWibDateStr(now);
    const opensAt = now.toISOString();
    const isSetoran = isTahfidzActivity(activity);
    const finalDuration = durationMinutes || (isSetoran ? 120 : 60);
    const closesAtDate = new Date(now.getTime() + finalDuration * 60 * 1000);
    const closesAt = closesAtDate.toISOString();
    const sessionId = `sess-${todayStr}-${activity.id}`;

    const newSession: AttendanceSession = {
      id: sessionId,
      activity_id: activity.id,
      activity_name: activity.name,
      activity_code: activity.code,
      operational_date: todayStr,
      opens_at: opensAt,
      closes_at: closesAt,
      status: 'open',
      duration_minutes: finalDuration,
      opened_by: currentUser?.id || 'musyrif-1',
      opened_by_name: currentUser?.full_name || 'Musyrif',
    };

    // Update state: dukung multi-sesi kegiatan berbeda secara bersamaan
    // Gantikan sesi untuk kegiatan & tanggal yang sama (baik open maupun closed sebelumnya)
    setAttendanceSessions((prev) => {
      const filtered = prev.filter(
        (s) =>
          !(
            s.activity_id === activity.id &&
            (s.operational_date?.substring(0, 10) === todayStr || s.operational_date === todayStr)
          )
      );
      return [newSession, ...filtered];
    });

    // PENTING: Bersihkan catatan Alpa otomatis untuk kegiatan ini hari ini agar santri bisa absen normal
    setAttendanceRecords((prev) =>
      prev.filter(
        (r) =>
          !(
            r.activity_id === activity.id &&
            (r.operational_date?.substring(0, 10) === todayStr || r.operational_date === todayStr) &&
            (r.id.startsWith('att-alpa-') ||
              r.review_note?.includes('Otomatis Alpa') ||
              (r.status === 'alpa' && r.santri_status === 'belum_absen'))
          )
      )
    );

    // Catat Audit Log
    const auditEntry: AuditLog = {
      id: `audit-${Date.now()}`,
      actor_id: currentUser?.id || 'musyrif-1',
      actor_name: currentUser?.full_name || 'Musyrif',
      action: 'BUKA_SESI_ABSENSI',
      entity_type: 'attendance_session',
      entity_id: sessionId,
      reason: `Musyrif membuka sesi absensi "${activity.name}" durasi ${finalDuration} menit (berakhir ${closesAtDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB).`,
      created_at: now.toISOString(),
    };
    setAuditLogs((prev) => [auditEntry, ...prev]);

    // Sinkronkan ke Supabase jika terhubung
    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('attendance_sessions').upsert(
          {
            id: sessionId,
            activity_id: newSession.activity_id,
            operational_date: newSession.operational_date,
            opens_at: newSession.opens_at,
            closes_at: newSession.closes_at,
            status: 'open',
          },
          { onConflict: 'activity_id,operational_date' }
        );

        // Hapus record alpa otomatis di Supabase untuk sesi yang baru dibuka ini
        await supabase
          .from('attendance_records')
          .delete()
          .eq('activity_id', activity.id)
          .eq('operational_date', todayStr)
          .eq('status', 'alpa')
          .eq('santri_status', 'belum_absen');
      } catch (err) {
        console.warn('Gagal sync session ke Supabase:', err);
      }
    }

    // Kirim Web Push Notification ke HP seluruh santri (non-blocking)
    const closesLabel = closesAtDate.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    });
    triggerPushNotification({
      title: `Sesi Absen Dibuka: ${activity.name}`,
      message: `Durasi ${finalDuration} menit (s/d ${closesLabel} WIB). Ketuk untuk langsung presensi sekarang.`,
      url: '/santri/absensi?type=hadir',
      tag: `sess-open-${activity.id}-${todayStr}`,
      targetRole: 'santri',
    }).catch((err) => console.warn('Push notification trigger error:', err));

    return {
      success: true,
      session: newSession,
      message: `Sesi absensi "${activity.name}" berhasil dibuka (${finalDuration} menit). Santri kini dapat melakukan presensi.`,
    };
  };

  // Musyrif Action: Tutup Sesi Absensi Lebih Cepat
  const closeAttendanceSession = async (
    sessionId: string
  ): Promise<{ success: boolean; message: string }> => {
    const now = new Date();
    const closedAt = now.toISOString();

    const targetSession = attendanceSessions.find((s) => s.id === sessionId);
    const closedSessionName = targetSession?.activity_name || 'kegiatan';

    setAttendanceSessions((prev) =>
      prev.map((s) => {
        if (s.id === sessionId) {
          return {
            ...s,
            status: 'closed' as const,
            closed_at: closedAt,
            closed_by: currentUser.id,
            closed_by_name: currentUser.full_name || 'Musyrif',
          };
        }
        return s;
      })
    );

    // Ambil daftar student_id yang SUDAH absen dari Supabase terlebih dahulu agar tidak salah tandai Alpa
    const supabase = getSupabase();
    const remoteRecordedStudentIds = new Set<string>();
    let remoteCheckFailed = false;
    if (supabase && isSupabaseConnected && targetSession) {
      try {
        const sessionDate = targetSession.operational_date?.substring(0, 10);
        const targetActIds =
          targetSession.activity_id === 'act-4' ? ['act-4', 'act-8'] : [targetSession.activity_id];

        const [byActRes, bySessRes] = await Promise.all([
          supabase
            .from('attendance_records')
            .select('student_id, status, id, santri_status')
            .in('activity_id', targetActIds)
            .eq('operational_date', sessionDate || ''),
          supabase
            .from('attendance_records')
            .select('student_id, status, id, santri_status')
            .eq('session_id', sessionId),
        ]);

        if (byActRes.error && bySessRes.error) {
          remoteCheckFailed = true;
        } else {
          const mergedRows = [...(byActRes.data || []), ...(bySessRes.data || [])];
          mergedRows.forEach((row: { student_id?: string; status?: string; id?: string; santri_status?: string }) => {
            if (row.student_id) remoteRecordedStudentIds.add(row.student_id);
          });
        }
      } catch (err) {
        remoteCheckFailed = true;
        console.warn('Gagal memeriksa absen terbaru di Supabase sebelum tutup sesi:', err);
      }
    }

    // Otomatis tandai santri aktif yang belum absen sebagai ALPA
    // PENTING: Jika gagal mengecek data terbaru di Supabase, JANGAN buat auto-alpa agar santri yang sudah hadir tidak salah ditandai Alpa.
    const autoAlpaRecords: AttendanceRecord[] = [];
    if (targetSession && !remoteCheckFailed) {
      const activeSantri = profiles.filter((p) => p.role === 'santri' && p.is_active);
      const sessionDate = targetSession.operational_date?.substring(0, 10);

      activeSantri.forEach((santri) => {
        if (remoteRecordedStudentIds.has(santri.id)) return;

        const hasRecord = attendanceRecords.some(
          (r) =>
            r.student_id === santri.id &&
            (r.session_id === sessionId ||
              (r.activity_id === targetSession.activity_id &&
                r.operational_date?.substring(0, 10) === sessionDate))
        );

        if (!hasRecord) {
          const autoAlpaRecord: AttendanceRecord = {
            id: `att-alpa-${sessionId}-${santri.id}`,
            session_id: sessionId,
            student_id: santri.id,
            student_name: santri.full_name,
            student_number: santri.student_number,
            group_name: santri.group_name,
            activity_id: targetSession.activity_id,
            activity_name: targetSession.activity_name,
            operational_date: sessionDate || now.toISOString().split('T')[0],
            attendance_type: 'alpa',
            status: 'alpa',
            santri_status: 'belum_absen',
            musyrif_status: 'alpa',
            has_discrepancy: false,
            is_verified: true,
            photo_path: santri.avatar_url || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80',
            latitude: -6.9175,
            longitude: 107.6191,
            gps_accuracy_m: 0,
            location_captured_at: closedAt,
            distance_from_site_m: 0,
            review_note: 'Otomatis Alpa: Santri tidak melakukan presensi hingga sesi ditutup.',
            submitted_at: closedAt,
            reviewed_by: currentUser.id,
            reviewed_by_name: currentUser.full_name || 'Musyrif',
            reviewed_at: closedAt,
          };
          autoAlpaRecords.push(autoAlpaRecord);
        }
      });
    }

    if (autoAlpaRecords.length > 0) {
      setAttendanceRecords((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const toAdd = autoAlpaRecords.filter((r) => !existingIds.has(r.id));
        return [...toAdd, ...prev];
      });
    }

    // Catat Audit Log
    const auditEntry: AuditLog = {
      id: `audit-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name || 'Musyrif',
      action: 'TUTUP_SESI_ABSENSI',
      entity_type: 'attendance_session',
      entity_id: sessionId,
      reason: `Musyrif menutup sesi absensi "${closedSessionName}" pada ${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB. ${autoAlpaRecords.length > 0 ? `${autoAlpaRecords.length} santri tidak absen otomatis ditandai Alpa.` : ''}`,
      created_at: now.toISOString(),
    };
    setAuditLogs((prev) => [auditEntry, ...prev]);

    // Sinkronkan ke Supabase jika terhubung
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('attendance_sessions')
          .update({
            status: 'closed',
            closes_at: closedAt,
          })
          .eq('activity_id', targetSession?.activity_id || '')
          .eq('operational_date', targetSession?.operational_date || '');

        if (autoAlpaRecords.length > 0) {
          const rowsToUpsert = autoAlpaRecords.map((r) => ({
            id: r.id,
            session_id: r.session_id,
            student_id: r.student_id,
            activity_id: r.activity_id,
            operational_date: r.operational_date,
            attendance_type: 'alpa',
            status: 'alpa',
            santri_status: 'belum_absen',
            musyrif_status: 'alpa',
            has_discrepancy: false,
            is_verified: true,
            review_note: r.review_note,
            submitted_at: closedAt,
            reviewed_by: currentUser.id,
            reviewed_at: closedAt,
          }));
          await supabase.from('attendance_records').upsert(rowsToUpsert);
        }
      } catch (err) {
        console.warn('Gagal update session closed / auto alpa ke Supabase:', err);
      }
    }

    return {
      success: true,
      message: `Sesi absensi "${closedSessionName}" telah resmi ditutup. ${autoAlpaRecords.length > 0 ? `${autoAlpaRecords.length} santri otomatis ditandai Alpa.` : ''}`,
    };
  };

  // Musyrif Action: Liburkan / Batalkan Sesi Kegiatan pada Tanggal Tertentu
  // Menghapus sesi (attendance_sessions) & seluruh catatan absen/alpa pada tanggal & kegiatan tersebut
  // agar kegiatan dianggap LIBUR / KOSONG dan tidak membebani santri dengan Alpa.
  const cancelActivitySession = async ({
    activityId,
    operationalDate,
    reason,
  }: {
    activityId: string;
    operationalDate: string;
    reason?: string;
  }): Promise<{ success: boolean; removedRecords: number; removedSessions: number; message: string }> => {
    const cleanDate = operationalDate.substring(0, 10);
    const activity = activities.find((a) => a.id === activityId);
    const activityName = activity?.name || 'Kegiatan';
    const targetActIds = activityId === 'act-4' ? ['act-4', 'act-8'] : [activityId];

    const matchesTargetSession = (s: AttendanceSession) => {
      if (!targetActIds.includes(s.activity_id)) return false;
      const sDate = s.operational_date?.substring(0, 10) || (s.opens_at ? getWibDateStr(s.opens_at) : '');
      return sDate === cleanDate;
    };

    const matchesTargetRecord = (r: AttendanceRecord) => {
      if (!targetActIds.includes(r.activity_id)) return false;
      const rDate = r.operational_date?.substring(0, 10) || (r.submitted_at ? getWibDateStr(r.submitted_at) : '');
      return rDate === cleanDate || Boolean(r.session_id?.includes(cleanDate));
    };

    const removedSessionsCount = attendanceSessions.filter(matchesTargetSession).length;
    const removedRecordsCount = attendanceRecords.filter(matchesTargetRecord).length;

    setAttendanceSessions((prev) => prev.filter((s) => !matchesTargetSession(s)));
    setAttendanceRecords((prev) => prev.filter((r) => !matchesTargetRecord(r)));

    const now = new Date();
    const auditEntry: AuditLog = {
      id: `audit-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name || 'Musyrif',
      action: 'LIBURKAN_SESI_KEGIATAN',
      entity_type: 'attendance_session',
      entity_id: `cancel-${cleanDate}-${activityId}`,
      before_data: {
        activity_id: activityId,
        activity_name: activityName,
        operational_date: cleanDate,
        removed_sessions: removedSessionsCount,
        removed_records: removedRecordsCount,
      },
      after_data: { status: 'libur' },
      reason:
        reason?.trim() ||
        `Musyrif meliburkan sesi "${activityName}" pada tanggal ${cleanDate}. ${removedRecordsCount} catatan absensi dibersihkan agar tidak terhitung Alpa.`,
      created_at: now.toISOString(),
    };
    setAuditLogs((prev) => [auditEntry, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        // Hapus attendance_records terlebih dahulu (menghindari constraint foreign key ke attendance_sessions)
        await supabase
          .from('attendance_records')
          .delete()
          .in('activity_id', targetActIds)
          .eq('operational_date', cleanDate);

        await supabase
          .from('attendance_sessions')
          .delete()
          .in('activity_id', targetActIds)
          .eq('operational_date', cleanDate);

        await supabase.from('audit_logs').insert({
          id: auditEntry.id,
          actor_id: currentUser.id,
          action: auditEntry.action,
          entity_type: auditEntry.entity_type,
          entity_id: auditEntry.entity_id,
          before_data: auditEntry.before_data,
          after_data: auditEntry.after_data,
          reason: auditEntry.reason,
          created_at: auditEntry.created_at,
        });
      } catch (err) {
        console.warn('Gagal meliburkan sesi kegiatan di Supabase:', err);
        return {
          success: false,
          removedRecords: removedRecordsCount,
          removedSessions: removedSessionsCount,
          message: 'Gagal menyinkronkan pembatalan sesi ke Supabase. Silakan coba lagi.',
        };
      }
    }

    return {
      success: true,
      removedRecords: removedRecordsCount,
      removedSessions: removedSessionsCount,
      message: `Sesi "${activityName}" tanggal ${cleanDate} berhasil diliburkan! (${removedSessionsCount} sesi & ${removedRecordsCount} catatan dibersihkan, seluruh santri tidak terhitung Alpa.)`,
    };
  };

  // Helper: Ambil riwayat setoran tahfidz terakhir santri (bisa difilter per santri atau mode ziyadah/murojaah)
  const getLastTahfidzRecord = (
    studentId?: string,
    mode?: import('@/types').TahfidzMode
  ): AttendanceRecord | undefined => {
    const targetStudentId = studentId || currentUser.id;
    return attendanceRecords
      .filter((r) => {
        if (r.student_id !== targetStudentId) return false;
        if (!r.tahfidz_juz) return false;
        if (mode && r.tahfidz_mode && r.tahfidz_mode !== mode) return false;
        return true;
      })
      .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())[0];
  };

  // Real Attendance Submission with Supabase Storage upload, DB Insert & Geovalidation
  const submitAttendance = async ({
    activityId,
    type,
    photoDataUrl,
    coords,
    permissionReason,
    tahfidzMode,
    tahfidzJuz,
    tahfidzHalaman,
    tahfidzHalamanEnd,
    tahfidzNotes,
    tahfidzClass,
    tahfidzUstadzName,
  }: {
    activityId: string;
    type: AttendanceType;
    photoDataUrl: string;
    coords: { latitude: number; longitude: number; accuracy: number };
    permissionReason?: string;
    tahfidzMode?: import('@/types').TahfidzMode;
    tahfidzJuz?: number;
    tahfidzHalaman?: number;
    tahfidzHalamanEnd?: number;
    tahfidzNotes?: string;
    tahfidzClass?: string;
    tahfidzUstadzName?: string;
  }) => {
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) {
      return {
        success: false,
        record: {} as AttendanceRecord,
        message: 'Kegiatan tidak ditemukan atau sudah tidak aktif.',
      };
    }

    const todayStr = getWibDateStr(effectiveTime);

    // Cek apakah ada sesi presensi aktif yang sedang DIBUKA oleh Musyrif
    const currentActiveSession = attendanceSessions.find(
      (s) =>
        s.activity_id === activityId &&
        (s.operational_date?.substring(0, 10) === todayStr || s.operational_date === todayStr) &&
        s.status === 'open' &&
        new Date(s.closes_at).getTime() >= effectiveTime.getTime()
    );

    // Jika absen Hadir tetapi musyrif belum membuka sesi, tolak dengan sopan
    if (type === 'hadir' && !currentActiveSession) {
      return {
        success: false,
        record: {} as AttendanceRecord,
        message: `Sesi presensi untuk "${activity.name}" sedang tidak dibuka oleh Musyrif. Kegiatan dianggap libur atau belum dimulai.`,
      };
    }

    // Check if an existing record exists for this activity & date (abaikan placeholder alpa otomatis)
    const existing = attendanceRecords.find(
      (r) =>
        r.student_id === currentUser.id &&
        r.activity_id === activityId &&
        (r.operational_date?.substring(0, 10) === todayStr || r.operational_date === todayStr) &&
        r.santri_status !== 'belum_absen' &&
        !r.id.startsWith('att-alpa-') &&
        !r.review_note?.includes('Otomatis Alpa')
    );

    // If santri has ALREADY submitted a selfie / self-attendance, prevent duplicate
    if (existing && existing.santri_status && existing.santri_status !== 'belum_absen') {
      return {
        success: false,
        record: existing,
        message: `Anda sudah mengirimkan absensi mandiri untuk ${activity.name} hari ini (${existing.status}).`,
      };
    }

    // Geolocation verification
    const geoValidation = validateAttendanceLocation(
      { latitude: coords.latitude, longitude: coords.longitude },
      { latitude: activity.location_lat, longitude: activity.location_lng },
      activity.radius_m,
      activity.max_gps_accuracy_m,
      coords.accuracy
    );

    let calculatedStatus: AttendanceStatus = 'hadir_valid';
    let message = 'Absensi mandiri berhasil diverifikasi sistem!';

    if (type === 'izin') {
      calculatedStatus = 'izin_diajukan';
      message = 'Pengajuan izin berhasil dikirim dan menunggu persetujuan musyrif.';
    } else {
      if (!geoValidation.isWithinRadius) {
        calculatedStatus = 'ditolak_lokasi';
        message = `Anda berada di luar radius pondok (${Math.round(
          geoValidation.distanceMeters
        )}m). Absensi ditolak oleh sistem.`;
      } else {
        calculatedStatus = 'hadir_valid';
        message = `Alhamdulillah! Kehadiran ${activity.name} berhasil divalidasi sistem.`;
      }
    }

    // 1. Upload photo to Supabase Storage bucket
    const publicPhotoUrl = await uploadSelfieToStorage(photoDataUrl, currentUser.id);

    const targetRecordId = existing ? existing.id : `att-${Date.now()}`;
    const sessionId = currentActiveSession
      ? currentActiveSession.id
      : (existing ? existing.session_id : `sess-${todayStr}-${activity.code.toLowerCase()}`);

    // Presensi murni berbasis sistem mandiri santri (foto selfie & geotag GPS)
    const isTahfidzActivity = activity.code === 'SETORAN_PAGI' || activity.code === 'SETORAN_MALAM';
    let finalStatus: AttendanceStatus = calculatedStatus;

    // Resolve tahfidz class & ustadz name
    let resolvedTahfidzClass = tahfidzClass;
    let resolvedTahfidzUstadzName = tahfidzUstadzName;

    if (isTahfidzActivity) {
      if (activity.code === 'SETORAN_PAGI') {
        const studentPagiClass = (currentUser.class_tahfidz_pagi || '').trim().toUpperCase();
        const cls = resolvedTahfidzClass || (studentPagiClass === 'A' ? 'tahfidz_pagi_a' : 'tahfidz_pagi_b');
        resolvedTahfidzClass = cls;
        resolvedTahfidzUstadzName = cls === 'tahfidz_pagi_a' ? 'Ust. Firdaus' : 'Ustadz Suparlan';
      } else {
        const studentMalamClass = (currentUser.class_tahfidz_malam || '').trim().toUpperCase();
        const cls = resolvedTahfidzClass || (studentMalamClass === 'A' ? 'tahfidz_malam_a' : 'tahfidz_malam_b');
        resolvedTahfidzClass = cls;
        resolvedTahfidzUstadzName = cls === 'tahfidz_malam_a' ? 'Ust. Salman' : 'Ust. Zuhdi';
      }

      if (type === 'hadir' && calculatedStatus === 'hadir_valid') {
        finalStatus = 'hadir_valid';
        message = `Alhamdulillah! Presensi & setoran ${activity.name} berhasil divalidasi sistem.`;
      }
    }

    const updatedOrNewRecord: AttendanceRecord = {
      ...(existing || {}),
      id: targetRecordId,
      session_id: sessionId,
      student_id: currentUser.id,
      student_name: currentUser.full_name,
      student_number: currentUser.student_number,
      group_name: currentUser.group_name,
      activity_id: activity.id,
      activity_name: activity.name,
      operational_date: todayStr,
      attendance_type: type,
      status: finalStatus,
      santri_status: calculatedStatus,
      musyrif_status: undefined,
      has_discrepancy: false,
      discrepancy_reason: undefined,
      is_verified: finalStatus === 'hadir_valid',
      photo_path: publicPhotoUrl,
      latitude: coords.latitude,
      longitude: coords.longitude,
      gps_accuracy_m: coords.accuracy,
      location_captured_at: effectiveTime.toISOString(),
      distance_from_site_m: geoValidation.distanceMeters,
      submitted_at: effectiveTime.toISOString(),
      permission_reason: type === 'izin' ? permissionReason : undefined,
      permission_batch_id: type === 'izin' ? (existing?.permission_batch_id || `batch-${Date.now()}`) : undefined,
      tahfidz_mode: tahfidzMode || (tahfidzJuz ? (existing?.tahfidz_mode || 'ziyadah') : undefined),
      tahfidz_juz: tahfidzJuz !== undefined ? tahfidzJuz : existing?.tahfidz_juz,
      tahfidz_halaman: tahfidzHalaman !== undefined ? tahfidzHalaman : existing?.tahfidz_halaman,
      tahfidz_halaman_end: tahfidzHalamanEnd !== undefined ? tahfidzHalamanEnd : (tahfidzHalaman !== undefined ? tahfidzHalaman : existing?.tahfidz_halaman_end),
      tahfidz_notes: tahfidzNotes || existing?.tahfidz_notes,
      tahfidz_class: resolvedTahfidzClass || existing?.tahfidz_class,
      tahfidz_ustadz_name: resolvedTahfidzUstadzName || existing?.tahfidz_ustadz_name,
      tahfidz_status: tahfidzJuz ? (existing?.tahfidz_status || 'menunggu_validasi') : existing?.tahfidz_status,
    };

    // Update local state (sekalian bersihkan placeholder att-alpa lama untuk kegiatan & tanggal ini jika ada)
    const isAlpaPlaceholderForSameSlot = (r: AttendanceRecord) =>
      r.student_id === currentUser.id &&
      r.activity_id === activity.id &&
      r.operational_date?.substring(0, 10) === todayStr &&
      (r.id.startsWith('att-alpa-') ||
        r.review_note?.includes('Otomatis Alpa') ||
        (r.status === 'alpa' && r.santri_status === 'belum_absen'));

    if (existing) {
      setAttendanceRecords((prev) =>
        prev
          .filter((r) => !isAlpaPlaceholderForSameSlot(r))
          .map((r) => (r.id === existing.id ? updatedOrNewRecord : r))
      );
    } else {
      setAttendanceRecords((prev) => [
        updatedOrNewRecord,
        ...prev.filter((r) => !isAlpaPlaceholderForSameSlot(r)),
      ]);
    }

    // Send to Supabase Database if connected (WAJIB cek error agar tidak gagal diam-diam!)
    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        if (currentActiveSession) {
          await supabase.from('attendance_sessions').upsert(
            {
              id: sessionId,
              activity_id: activity.id,
              operational_date: todayStr,
              opens_at: currentActiveSession.opens_at,
              closes_at: currentActiveSession.closes_at,
              status: currentActiveSession.status,
            },
            { onConflict: 'activity_id,operational_date', ignoreDuplicates: true }
          );
        } else {
          // Pengajuan izin saat sesi tidak dibuka Musyrif: JANGAN membuat status 'open'!
          // Gunakan placeholder closed 0-menit (WIB +07:00) dengan ignoreDuplicates agar FK aman tapi sesi tetap libur.
          await supabase.from('attendance_sessions').upsert(
            {
              id: sessionId,
              activity_id: activity.id,
              operational_date: todayStr,
              opens_at: `${todayStr}T00:00:00+07:00`,
              closes_at: `${todayStr}T00:00:00+07:00`,
              status: 'closed',
            },
            { onConflict: 'activity_id,operational_date', ignoreDuplicates: true }
          );
        }

        const recordPayload = {
          id: targetRecordId,
          session_id: sessionId,
          activity_id: activity.id,
          operational_date: todayStr,
          student_id: currentUser.id,
          attendance_type: type,
          status: finalStatus,
          santri_status: calculatedStatus,
          musyrif_status: null,
          has_discrepancy: false,
          discrepancy_reason: null,
          is_verified: true,
          photo_path: publicPhotoUrl,
          latitude: coords.latitude,
          longitude: coords.longitude,
          gps_accuracy_m: coords.accuracy,
          location_captured_at: effectiveTime.toISOString(),
          distance_from_site_m: geoValidation.distanceMeters,
          submitted_at: effectiveTime.toISOString(),
          permission_reason: type === 'izin' ? permissionReason : null,
          permission_batch_id: type === 'izin' ? (existing?.permission_batch_id || `batch-${Date.now()}`) : null,
          tahfidz_mode: tahfidzMode || (tahfidzJuz ? (existing?.tahfidz_mode || 'ziyadah') : null),
          tahfidz_juz: tahfidzJuz !== undefined ? tahfidzJuz : (existing?.tahfidz_juz ?? null),
          tahfidz_halaman: tahfidzHalaman !== undefined ? tahfidzHalaman : (existing?.tahfidz_halaman ?? null),
          tahfidz_halaman_end:
            tahfidzHalamanEnd !== undefined
              ? tahfidzHalamanEnd
              : tahfidzHalaman !== undefined
                ? tahfidzHalaman
                : (existing?.tahfidz_halaman_end ?? null),
          tahfidz_notes: tahfidzNotes || existing?.tahfidz_notes || null,
          tahfidz_class: resolvedTahfidzClass || existing?.tahfidz_class || null,
          tahfidz_ustadz_name: resolvedTahfidzUstadzName || existing?.tahfidz_ustadz_name || null,
          tahfidz_status: tahfidzJuz ? (existing?.tahfidz_status || 'menunggu_validasi') : (existing?.tahfidz_status || null),
        };

        let { error: upsertErr } = await supabase.from('attendance_records').upsert(recordPayload);
        if (upsertErr) {
          // Retry sekali lagi setelah jeda singkat jika sinyal sempat putus
          await new Promise((r) => setTimeout(r, 700));
          const retryRes = await supabase.from('attendance_records').upsert(recordPayload);
          upsertErr = retryRes.error;
        }

        if (upsertErr) {
          console.error('Gagal menyimpan attendance_records ke Supabase:', upsertErr);
          // Rollback state lokal agar santri tahu absennya belum tersimpan di server
          if (!existing) {
            setAttendanceRecords((prev) => prev.filter((r) => r.id !== targetRecordId));
          }
          return {
            success: false,
            record: updatedOrNewRecord,
            message: 'Gagal menyimpan absensi ke server (sinyal lemah/gangguan). Silakan tekan kirim ulang.',
          };
        }

        // Bersihkan placeholder att-alpa lama di Supabase untuk santri & sesi ini jika sempat ada
        await supabase
          .from('attendance_records')
          .delete()
          .eq('student_id', currentUser.id)
          .eq('activity_id', activity.id)
          .eq('operational_date', todayStr)
          .eq('status', 'alpa')
          .eq('santri_status', 'belum_absen');
      } catch (err) {
        console.warn('Failed to insert attendance into Supabase:', err);
        if (!existing) {
          setAttendanceRecords((prev) => prev.filter((r) => r.id !== targetRecordId));
        }
        return {
          success: false,
          record: updatedOrNewRecord,
          message: 'Koneksi ke server terputus saat menyimpan absensi. Silakan coba kirim ulang.',
        };
      }
    }

    return {
      success: calculatedStatus === 'hadir_valid' || calculatedStatus === 'izin_diajukan',
      record: updatedOrNewRecord,
      message,
    };
  };

  // Submit multi-activity permission in a single request
  const submitMultiPermission = async ({
    targets,
    photoDataUrl,
    coords,
    permissionReason,
  }: {
    targets: { activityId: string; operationalDate?: string }[];
    photoDataUrl: string;
    coords: { latitude: number; longitude: number; accuracy: number };
    permissionReason: string;
  }) => {
    if (!targets || targets.length === 0) {
      return {
        success: false,
        records: [],
        batchId: '',
        message: 'Tidak ada kegiatan yang dipilih untuk izin.',
      };
    }

    const todayStr = getWibDateStr(effectiveTime);
    const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Upload photo to Supabase storage once
    const publicPhotoUrl = await uploadSelfieToStorage(photoDataUrl, currentUser.id);

    const createdOrUpdatedRecords: AttendanceRecord[] = [];
    const supabase = getSupabase();

    for (const target of targets) {
      const activity = activities.find((a) => a.id === target.activityId);
      if (!activity) continue;

      const targetDate = target.operationalDate || todayStr;

      // Strict check: Jangan izinkan pembuatan izin untuk kegiatan yang tidak terjadwal di hari tersebut
      if (!isActivityScheduledOnDate(activity, targetDate)) {
        continue;
      }

      const existing = attendanceRecords.find(
        (r) =>
          r.student_id === currentUser.id &&
          r.activity_id === target.activityId &&
          r.operational_date === targetDate
      );

      const targetRecordId = existing
        ? existing.id
        : `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sessionId = existing
        ? existing.session_id
        : `sess-${targetDate}-${activity.code.toLowerCase()}`;

      const geoValidation = validateAttendanceLocation(
        { latitude: coords.latitude, longitude: coords.longitude },
        { latitude: activity.location_lat, longitude: activity.location_lng },
        activity.radius_m,
        activity.max_gps_accuracy_m,
        coords.accuracy
      );

      const newRecord: AttendanceRecord = {
        ...(existing || {}),
        id: targetRecordId,
        session_id: sessionId,
        student_id: currentUser.id,
        student_name: currentUser.full_name,
        student_number: currentUser.student_number,
        group_name: currentUser.group_name,
        activity_id: activity.id,
        activity_name: activity.name,
        operational_date: targetDate,
        attendance_type: 'izin',
        status: 'izin_diajukan',
        santri_status: 'izin_diajukan',
        musyrif_status: existing?.musyrif_status,
        has_discrepancy: false,
        is_verified: true,
        photo_path: publicPhotoUrl,
        latitude: coords.latitude,
        longitude: coords.longitude,
        gps_accuracy_m: coords.accuracy,
        location_captured_at: effectiveTime.toISOString(),
        distance_from_site_m: geoValidation.distanceMeters,
        submitted_at: effectiveTime.toISOString(),
        permission_reason: permissionReason,
        permission_batch_id: batchId,
      };

      createdOrUpdatedRecords.push(newRecord);

      if (supabase && isSupabaseConnected) {
        try {
          // JANGAN pernah membuka sesi (status: 'open') hanya karena santri mengajukan izin!
          // Pakai placeholder closed 0-menit (WIB +07:00) + ignoreDuplicates agar tidak menimpa sesi asli Musyrif.
          await supabase.from('attendance_sessions').upsert(
            {
              id: sessionId,
              activity_id: activity.id,
              operational_date: targetDate,
              opens_at: `${targetDate}T00:00:00+07:00`,
              closes_at: `${targetDate}T00:00:00+07:00`,
              status: 'closed',
            },
            { onConflict: 'activity_id,operational_date', ignoreDuplicates: true }
          );

          await supabase.from('attendance_records').upsert({
            id: targetRecordId,
            session_id: sessionId,
            activity_id: activity.id,
            operational_date: targetDate,
            student_id: currentUser.id,
            attendance_type: 'izin',
            status: 'izin_diajukan',
            santri_status: 'izin_diajukan',
            musyrif_status: existing?.musyrif_status || null,
            has_discrepancy: false,
            is_verified: true,
            photo_path: publicPhotoUrl,
            latitude: coords.latitude,
            longitude: coords.longitude,
            gps_accuracy_m: coords.accuracy,
            location_captured_at: effectiveTime.toISOString(),
            distance_from_site_m: geoValidation.distanceMeters,
            submitted_at: effectiveTime.toISOString(),
            permission_reason: permissionReason,
            permission_batch_id: batchId,
          });
        } catch (err) {
          console.warn('Failed to insert batch permission into Supabase:', err);
        }
      }
    }

    // Update local state in one go
    setAttendanceRecords((prev) => {
      const recordMap = new Map(createdOrUpdatedRecords.map((r) => [r.id, r]));
      const updatedList = prev.map((r) => (recordMap.has(r.id) ? recordMap.get(r.id)! : r));
      const newItems = createdOrUpdatedRecords.filter((r) => !prev.some((p) => p.id === r.id));
      return [...newItems, ...updatedList];
    });

    return {
      success: true,
      records: createdOrUpdatedRecords,
      batchId,
      message: `Alhamdulillah! Pengajuan izin untuk ${createdOrUpdatedRecords.length} kegiatan berhasil dikirim dan menunggu persetujuan musyrif.`,
    };
  };

  // Review permission (Approve / Reject) by Musyrif with optional batch support
  const reviewPermission = async (
    recordId: string,
    status: AttendanceStatus,
    reviewNote?: string,
    applyToBatch?: boolean
  ) => {
    const record = attendanceRecords.find((r) => r.id === recordId);
    if (!record) return;

    const targetRecords =
      applyToBatch && record.permission_batch_id
        ? attendanceRecords.filter(
          (r) =>
            r.permission_batch_id === record.permission_batch_id &&
            r.student_id === record.student_id
        )
        : [record];

    const targetIds = new Set(targetRecords.map((r) => r.id));

    const resolvedPermType: AttendanceType | undefined =
      status === 'izin_disetujui' || status === 'izin_diajukan'
        ? 'izin'
        : status === 'hadir_valid'
          ? 'hadir'
          : status === 'izin_ditolak' || status === 'alpa'
            ? 'alpa'
            : undefined;
    const resolvedMusyrifPermStatus: 'hadir' | 'izin' | 'alpa' | undefined =
      status === 'izin_disetujui'
        ? 'izin'
        : status === 'hadir_valid'
          ? 'hadir'
          : status === 'izin_ditolak' || status === 'alpa'
            ? 'alpa'
            : undefined;

    const updated = attendanceRecords.map((r) => {
      if (targetIds.has(r.id)) {
        return {
          ...r,
          status,
          attendance_type: resolvedPermType || r.attendance_type,
          musyrif_status: resolvedMusyrifPermStatus ?? r.musyrif_status,
          is_verified: true,
          reviewed_by: currentUser.id,
          reviewed_by_name: currentUser.full_name,
          reviewed_at: effectiveTime.toISOString(),
          review_note: reviewNote,
        };
      }
      return r;
    });

    setAttendanceRecords(updated);

    const supabase = getSupabase();
    const newAudits: AuditLog[] = [];

    for (const tr of targetRecords) {
      const audit: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor_id: currentUser.id,
        actor_name: currentUser.full_name,
        action: 'REVIEW_PERMISSION',
        entity_type: 'attendance_record',
        entity_id: tr.id,
        before_data: { status: tr.status },
        after_data: { status, review_note: reviewNote },
        reason:
          reviewNote ||
          (targetRecords.length > 1
            ? `Tinjauan izin multi-kegiatan (${targetRecords.length} sesi) oleh musyrif`
            : 'Tinjauan izin musyrif'),
        created_at: effectiveTime.toISOString(),
      };
      newAudits.push(audit);

      if (supabase && isSupabaseConnected) {
        try {
          await supabase
            .from('attendance_records')
            .update({
              status,
              ...(resolvedPermType ? { attendance_type: resolvedPermType } : {}),
              ...(resolvedMusyrifPermStatus ? { musyrif_status: resolvedMusyrifPermStatus } : {}),
              is_verified: true,
              reviewed_by: currentUser.id,
              reviewed_at: effectiveTime.toISOString(),
              review_note: reviewNote,
            })
            .eq('id', tr.id);

          await supabase.from('audit_logs').insert({
            id: audit.id,
            actor_id: currentUser.id,
            action: 'REVIEW_PERMISSION',
            entity_type: 'attendance_record',
            entity_id: tr.id,
            before_data: { status: tr.status },
            after_data: { status, review_note: reviewNote },
            reason: audit.reason,
            created_at: effectiveTime.toISOString(),
          });
        } catch (err) {
          console.warn('Failed to update Supabase permission:', err);
        }
      }
    }

    setAuditLogs((prev) => [...newAudits, ...prev]);
  };

  // Manual correction by musyrif
  const correctAttendance = async (
    recordId: string,
    newStatus: AttendanceStatus,
    reason: string
  ) => {
    const record = attendanceRecords.find((r) => r.id === recordId);
    if (!record) return;

    const oldStatus = record.status;
    const correctionEntry = {
      original_status: oldStatus,
      corrected_status: newStatus,
      reason,
      corrected_by: currentUser.full_name,
      corrected_at: effectiveTime.toISOString(),
    };

    const resolvedCorrType: AttendanceType =
      newStatus === 'hadir_valid'
        ? 'hadir'
        : newStatus === 'izin_disetujui' || newStatus === 'izin_diajukan'
          ? 'izin'
          : 'alpa';
    const resolvedCorrMusyrif: 'hadir' | 'izin' | 'alpa' =
      newStatus === 'hadir_valid'
        ? 'hadir'
        : newStatus === 'izin_disetujui' || newStatus === 'izin_diajukan'
          ? 'izin'
          : 'alpa';

    const updated = attendanceRecords.map((r) => {
      if (r.id === recordId) {
        return {
          ...r,
          status: newStatus,
          attendance_type: resolvedCorrType,
          musyrif_status: resolvedCorrMusyrif,
          is_verified: true,
          audit_corrections: [...(r.audit_corrections || []), correctionEntry],
        };
      }
      return r;
    });

    setAttendanceRecords(updated);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'MANUAL_CORRECTION',
      entity_type: 'attendance_record',
      entity_id: recordId,
      before_data: { status: oldStatus },
      after_data: { status: newStatus },
      reason,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('attendance_records')
          .update({
            status: newStatus,
            attendance_type: resolvedCorrType,
            musyrif_status: resolvedCorrMusyrif,
            is_verified: true,
          })
          .eq('id', recordId);

        await supabase.from('audit_logs').insert({
          id: audit.id,
          actor_id: currentUser.id,
          action: 'MANUAL_CORRECTION',
          entity_type: 'attendance_record',
          entity_id: recordId,
          before_data: { status: oldStatus },
          after_data: { status: newStatus },
          reason,
          created_at: effectiveTime.toISOString(),
        });
      } catch (err) {
        console.warn('Failed to correct record in Supabase:', err);
      }
    }
  };

  // Absensi manual batch oleh musyrif untuk seluruh santri pada suatu kegiatan
  const submitManualBatchAttendance = async ({
    activityId,
    operationalDate,
    entries,
  }: {
    activityId: string;
    operationalDate: string;
    entries: { studentId: string; status: 'hadir' | 'izin' | 'alpa'; note?: string }[];
  }) => {
    const activity = activities.find((a) => a.id === activityId);
    if (!activity) {
      return { success: false, discrepancyCount: 0, totalUpdated: 0, message: 'Kegiatan tidak ditemukan.' };
    }

    let discrepancyCount = 0;
    const nowIso = effectiveTime.toISOString();
    const sessionId = `sess-${operationalDate}-${activity.code.toLowerCase()}`;

    const updatedRecordsMap = new Map<string, AttendanceRecord>();
    attendanceRecords.forEach((r) => {
      updatedRecordsMap.set(r.id, r);
    });

    const recordsToUpsertInDb: any[] = [];

    entries.forEach((entry) => {
      // Cari catatan presensi yang sudah ada untuk santri ini di tanggal & kegiatan tsb
      const existing = attendanceRecords.find(
        (r) =>
          r.student_id === entry.studentId &&
          r.activity_id === activityId &&
          (r.operational_date?.substring(0, 10) === operationalDate.substring(0, 10) ||
            r.session_id?.includes(operationalDate.substring(0, 10)))
      );

      const student = profiles.find((p) => p.id === entry.studentId);
      const studentName = student?.full_name || 'Santri';
      const studentNumber = student?.student_number;
      const groupName = student?.group_name;

      const santriStatus: AttendanceStatus = existing?.santri_status || existing?.status || 'belum_absen';
      const disc = checkDiscrepancy(santriStatus, entry.status);
      if (disc.hasDiscrepancy) {
        discrepancyCount++;
      }

      let finalStatus: AttendanceStatus;
      if (entry.status === 'hadir') {
        finalStatus = 'hadir_valid';
      } else if (entry.status === 'izin') {
        finalStatus = 'izin_disetujui';
      } else {
        finalStatus = 'alpa';
      }

      const fallbackSelfie = student?.avatar_url || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80';

      if (existing) {
        const updated: AttendanceRecord = {
          ...existing,
          attendance_type: entry.status,
          musyrif_status: entry.status,
          santri_status: santriStatus,
          has_discrepancy: disc.hasDiscrepancy,
          discrepancy_reason: disc.hasDiscrepancy ? disc.reason : undefined,
          is_verified: true,
          status: finalStatus,
          reviewed_by: currentUser.id,
          reviewed_by_name: currentUser.full_name,
          reviewed_at: nowIso,
          review_note: entry.note || existing.review_note,
        };
        updatedRecordsMap.set(existing.id, updated);
        recordsToUpsertInDb.push({
          id: existing.id,
          session_id: existing.session_id,
          activity_id: activity.id,
          operational_date: operationalDate.substring(0, 10),
          student_id: existing.student_id,
          attendance_type: entry.status,
          status: finalStatus,
          musyrif_status: entry.status,
          santri_status: santriStatus,
          has_discrepancy: disc.hasDiscrepancy,
          discrepancy_reason: disc.hasDiscrepancy ? disc.reason : null,
          is_verified: true,
          photo_path: existing.photo_path || fallbackSelfie,
          latitude: existing.latitude || activity.location_lat,
          longitude: existing.longitude || activity.location_lng,
          submitted_at: existing.submitted_at || nowIso,
          reviewed_by: currentUser.id,
          reviewed_at: nowIso,
          review_note: entry.note || existing.review_note || null,
        });
      } else {
        const newId = `att-m-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const newRecord: AttendanceRecord = {
          id: newId,
          session_id: sessionId,
          student_id: entry.studentId,
          student_name: studentName,
          student_number: studentNumber,
          group_name: groupName,
          activity_id: activity.id,
          activity_name: activity.name,
          operational_date: operationalDate.substring(0, 10),
          attendance_type: entry.status,
          status: finalStatus,
          santri_status: 'belum_absen',
          musyrif_status: entry.status,
          has_discrepancy: disc.hasDiscrepancy,
          discrepancy_reason: disc.hasDiscrepancy ? disc.reason : undefined,
          is_verified: true,
          photo_path: fallbackSelfie,
          latitude: activity.location_lat,
          longitude: activity.location_lng,
          distance_from_site_m: 0,
          gps_accuracy_m: 10,
          location_captured_at: nowIso,
          submitted_at: nowIso,
          reviewed_by: currentUser.id,
          reviewed_by_name: currentUser.full_name,
          reviewed_at: nowIso,
          review_note: entry.note,
        };
        updatedRecordsMap.set(newId, newRecord);
        recordsToUpsertInDb.push({
          id: newId,
          session_id: sessionId,
          student_id: entry.studentId,
          activity_id: activity.id,
          operational_date: operationalDate.substring(0, 10),
          attendance_type: entry.status,
          status: finalStatus,
          musyrif_status: entry.status,
          santri_status: 'belum_absen',
          has_discrepancy: disc.hasDiscrepancy,
          discrepancy_reason: disc.hasDiscrepancy ? disc.reason : null,
          is_verified: true,
          photo_path: newRecord.photo_path,
          latitude: activity.location_lat,
          longitude: activity.location_lng,
          submitted_at: nowIso,
          reviewed_by: currentUser.id,
          reviewed_at: nowIso,
          review_note: entry.note || null,
        });
      }
    });

    const newRecordsList = Array.from(updatedRecordsMap.values()).sort(
      (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
    );

    setAttendanceRecords(newRecordsList);

    // Langsung amankan ke localStorage agar tidak ter-reset saat navigasi / refresh
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : {};
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...parsed, attendanceRecords: newRecordsList })
      );
    } catch (e) {
      console.warn('LocalStorage save batch attendance error:', e);
    }

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'MANUAL_BATCH_ATTENDANCE',
      entity_type: 'attendance_session',
      entity_id: sessionId,
      before_data: null,
      after_data: { total: entries.length, discrepancies: discrepancyCount },
      reason: `Musyrif mencatat absensi manual untuk ${entries.length} santri pada ${activity.name}`,
      created_at: nowIso,
    };
    setAuditLogs((prev) => [audit, ...prev]);

    // Sinkronisasi ke Supabase jika terhubung
    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('attendance_sessions').upsert(
          {
            id: sessionId,
            activity_id: activity.id,
            operational_date: operationalDate,
            opens_at: `${operationalDate}T${activity.start_time}:00+07:00`,
            closes_at: `${operationalDate}T${activity.end_time}:00+07:00`,
            status: 'closed',
          },
          { onConflict: 'activity_id,operational_date', ignoreDuplicates: true }
        );

        for (const rec of recordsToUpsertInDb) {
          await supabase.from('attendance_records').upsert(rec);
        }

        await supabase.from('audit_logs').insert(audit);
      } catch (err) {
        console.warn('Failed to sync batch attendance to Supabase:', err);
      }
    }

    return {
      success: true,
      discrepancyCount,
      totalUpdated: entries.length,
      message:
        discrepancyCount > 0
          ? `Absensi manual tersimpan. Ditemukan ${discrepancyCount} santri dengan ketidaksamaan data yang perlu diverifikasi.`
          : `Alhamdulillah! Presensi manual untuk ${entries.length} santri berhasil disimpan dengan rapi.`,
    };
  };

  // Edit absensi santri dalam 1 bulan penuh oleh musyrif
  const updateStudentMonthlyAttendance = async ({
    studentId,
    monthKey,
    updates,
    reason,
  }: {
    studentId: string;
    monthKey: string;
    updates: {
      dateStr: string;
      activityId: string;
      status: 'hadir' | 'izin' | 'alpa';
      note?: string;
    }[];
    reason?: string;
  }) => {
    const student = profiles.find((p) => p.id === studentId);
    if (!student) {
      return { success: false, count: 0, message: 'Data santri tidak ditemukan.' };
    }
    if (!updates || updates.length === 0) {
      return { success: true, count: 0, message: 'Tidak ada perubahan absensi yang dipilih.' };
    }

    const nowIso = effectiveTime.toISOString();
    const updatedRecordsMap = new Map<string, AttendanceRecord>();
    attendanceRecords.forEach((r) => updatedRecordsMap.set(r.id, r));

    const recordsToUpsertInDb: any[] = [];
    const sessionsToUpsertInDb = new Map<string, any>();
    let countModified = 0;

    for (const update of updates) {
      const activity = activities.find((a) => a.id === update.activityId);
      if (!activity) continue;

      const sessionId = `sess-${update.dateStr}-${activity.code.toLowerCase()}`;
      sessionsToUpsertInDb.set(sessionId, {
        id: sessionId,
        activity_id: activity.id,
        operational_date: update.dateStr,
        opens_at: `${update.dateStr}T${activity.start_time}:00+07:00`,
        closes_at: `${update.dateStr}T${activity.end_time}:00+07:00`,
        status: 'closed',
      });

      let finalStatus: AttendanceStatus;
      if (update.status === 'hadir') {
        finalStatus = 'hadir_valid';
      } else if (update.status === 'izin') {
        finalStatus = 'izin_disetujui';
      } else {
        finalStatus = 'alpa';
      }

      // Cari record yang sudah ada di updatedRecordsMap
      const existing = Array.from(updatedRecordsMap.values()).find(
        (r) =>
          r.student_id === studentId &&
          r.activity_id === update.activityId &&
          (r.operational_date?.substring(0, 10) === update.dateStr.substring(0, 10) ||
            r.session_id?.includes(update.dateStr.substring(0, 10)))
      );

      const correctionEntry = {
        original_status: existing?.status || 'belum_absen',
        corrected_status: finalStatus,
        reason: reason || update.note || 'Penyesuaian rekap absensi bulanan oleh musyrif',
        corrected_by: currentUser.full_name,
        corrected_at: nowIso,
      };

      const fallbackSelfie =
        student.avatar_url ||
        'https://images.unsplash.com/photo-1544717305-2782549b5136?w=400&auto=format&fit=crop&q=80';

      if (existing) {
        const updatedRec: AttendanceRecord = {
          ...existing,
          attendance_type: update.status,
          status: finalStatus,
          musyrif_status: update.status,
          is_verified: true,
          has_discrepancy: false,
          discrepancy_reason: undefined,
          reviewed_by: currentUser.id,
          reviewed_by_name: currentUser.full_name,
          reviewed_at: nowIso,
          review_note: update.note || existing.review_note || reason,
          audit_corrections: [...(existing.audit_corrections || []), correctionEntry],
        };
        updatedRecordsMap.set(existing.id, updatedRec);
        recordsToUpsertInDb.push({
          id: existing.id,
          session_id: existing.session_id,
          student_id: studentId,
          activity_id: activity.id,
          operational_date: update.dateStr.substring(0, 10),
          attendance_type: update.status,
          status: finalStatus,
          musyrif_status: update.status,
          is_verified: true,
          has_discrepancy: false,
          photo_path: existing.photo_path || fallbackSelfie,
          latitude: existing.latitude || activity.location_lat,
          longitude: existing.longitude || activity.location_lng,
          submitted_at: existing.submitted_at || nowIso,
          reviewed_by: currentUser.id,
          reviewed_at: nowIso,
          review_note: update.note || existing.review_note || reason || null,
        });
        countModified++;
      } else {
        const newId = `att-m-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        const newRecord: AttendanceRecord = {
          id: newId,
          session_id: sessionId,
          student_id: studentId,
          student_name: student.full_name,
          student_number: student.student_number,
          group_name: student.group_name,
          activity_id: activity.id,
          activity_name: activity.name,
          operational_date: update.dateStr.substring(0, 10),
          attendance_type: update.status,
          status: finalStatus,
          santri_status: 'belum_absen',
          musyrif_status: update.status,
          has_discrepancy: false,
          is_verified: true,
          photo_path: fallbackSelfie,
          latitude: activity.location_lat,
          longitude: activity.location_lng,
          distance_from_site_m: 0,
          gps_accuracy_m: 10,
          location_captured_at: nowIso,
          submitted_at: nowIso,
          reviewed_by: currentUser.id,
          reviewed_by_name: currentUser.full_name,
          reviewed_at: nowIso,
          review_note: update.note || reason,
          audit_corrections: [correctionEntry],
        };
        updatedRecordsMap.set(newId, newRecord);
        recordsToUpsertInDb.push({
          id: newId,
          session_id: sessionId,
          student_id: studentId,
          activity_id: activity.id,
          operational_date: update.dateStr.substring(0, 10),
          attendance_type: update.status,
          status: finalStatus,
          musyrif_status: update.status,
          santri_status: 'belum_absen',
          has_discrepancy: false,
          is_verified: true,
          photo_path: newRecord.photo_path,
          latitude: activity.location_lat,
          longitude: activity.location_lng,
          submitted_at: nowIso,
          reviewed_by: currentUser.id,
          reviewed_at: nowIso,
          review_note: update.note || reason || null,
        });
        countModified++;
      }
    }

    const newRecordsList = Array.from(updatedRecordsMap.values()).sort(
      (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
    );
    setAttendanceRecords(newRecordsList);

    // Langsung amankan ke localStorage agar tidak ter-reset saat navigasi / refresh
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const parsed = stored ? JSON.parse(stored) : {};
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...parsed, attendanceRecords: newRecordsList })
      );
    } catch (e) {
      console.warn('LocalStorage save monthly student attendance error:', e);
    }

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'CORRECT_ATTENDANCE',
      entity_type: 'monthly_student_attendance',
      entity_id: `${studentId}-${monthKey}`,
      before_data: null,
      after_data: { studentId, monthKey, updatedEntriesCount: countModified },
      reason: reason || `Musyrif memperbarui ${countModified} absensi bulan ${monthKey} santri ${student.full_name}`,
      created_at: nowIso,
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        for (const sess of Array.from(sessionsToUpsertInDb.values())) {
          await supabase
            .from('attendance_sessions')
            .upsert(sess, { onConflict: 'activity_id,operational_date', ignoreDuplicates: true });
        }
        for (const rec of recordsToUpsertInDb) {
          await supabase.from('attendance_records').upsert(rec);
        }
        await supabase.from('audit_logs').insert(audit);
      } catch (err) {
        console.warn('Failed to sync monthly student attendance to Supabase:', err);
      }
    }

    return {
      success: true,
      count: countModified,
      message: `Berhasil memperbarui ${countModified} data absensi untuk ${student.full_name}.`,
    };
  };

  // Verifikasi hasil ketidaksamaan data santri vs musyrif
  const verifyDiscrepancy = async (
    recordId: string,
    finalStatus: AttendanceStatus,
    verificationNote?: string
  ) => {
    const record = attendanceRecords.find((r) => r.id === recordId);
    if (!record) {
      return { success: false, message: 'Catatan presensi tidak ditemukan.' };
    }

    const nowIso = effectiveTime.toISOString();
    const updated = attendanceRecords.map((r) => {
      if (r.id === recordId) {
        return {
          ...r,
          status: finalStatus,
          has_discrepancy: false,
          is_verified: true,
          verified_at: nowIso,
          verified_by: currentUser.id,
          verified_by_name: currentUser.full_name,
          verification_note: verificationNote || r.verification_note,
        };
      }
      return r;
    });

    setAttendanceRecords(updated);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'VERIFY_DISCREPANCY',
      entity_type: 'attendance_record',
      entity_id: recordId,
      before_data: {
        status: record.status,
        santri_status: record.santri_status,
        musyrif_status: record.musyrif_status,
        has_discrepancy: record.has_discrepancy,
      },
      after_data: {
        status: finalStatus,
        has_discrepancy: false,
        is_verified: true,
        verification_note: verificationNote,
      },
      reason: verificationNote || 'Verifikasi ketidaksamaan data santri vs musyrif',
      created_at: nowIso,
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('attendance_records')
          .update({
            status: finalStatus,
            has_discrepancy: false,
            is_verified: true,
            verified_at: nowIso,
            verified_by: currentUser.id,
            verification_note: verificationNote || null,
          })
          .eq('id', recordId);

        await supabase.from('audit_logs').insert(audit);
      } catch (err) {
        console.warn('Failed to update Supabase discrepancy verification:', err);
      }
    }

    return {
      success: true,
      message: `Presensi ${record.student_name} berhasil diverifikasi menjadi ${finalStatus === 'hadir_valid'
        ? 'Hadir'
        : finalStatus === 'izin_disetujui'
          ? 'Izin'
          : finalStatus === 'alpa'
            ? 'Alpa'
            : finalStatus
        }.`,
    };
  };

  // Validasi Setoran Tahfidz oleh Musyrif
  const validateTahfidzSetoran = async ({
    recordId,
    studentId,
    activityId,
    sessionId,
    operationalDate,
    tahfidzClass,
    mode,
    juz,
    halaman,
    halamanEnd,
    status,
    note,
  }: {
    recordId: string;
    studentId?: string;
    activityId?: string;
    sessionId?: string;
    operationalDate?: string;
    tahfidzClass?: string;
    mode?: import('@/types').TahfidzMode;
    juz?: number;
    halaman?: number;
    halamanEnd?: number;
    status: import('@/types').TahfidzValidationStatus;
    note?: string;
  }) => {
    const record = attendanceRecords.find((r) => r.id === recordId);
    const nowIso = effectiveTime.toISOString();

    if (!record) {
      // Find student if musyrif creates manual setoran for santri without an existing record
      const targetStudentId =
        studentId || (recordId.startsWith('draft-tahfidz-') ? recordId.split('-').pop() : undefined);
      const student = profiles.find((p) => p.id === targetStudentId);
      if (!student) {
        return { success: false, message: 'Catatan presensi atau data santri tidak ditemukan.' };
      }

      const targetOperationalDate = operationalDate || getWibDateStr(nowIso);
      const targetMode = mode || 'ziyadah';
      const targetJuz = juz !== undefined ? juz : 30;
      const targetHalaman = halaman !== undefined ? halaman : 1;
      const targetHalamanEnd = halamanEnd !== undefined ? halamanEnd : targetHalaman;
      const newStatus: AttendanceStatus =
        status === 'lancar' || status === 'perlu_diulang'
          ? 'hadir_valid'
          : status === 'tidak_lancar'
            ? 'alpa'
            : 'hadir_valid';

      const newRecId = `rec-tahfidz-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newRecord: AttendanceRecord = {
        id: newRecId,
        student_id: student.id,
        student_name: student.full_name,
        activity_id: activityId || 'act-3',
        activity_name: activityId === 'act-7' ? 'Setoran Malam' : 'Setoran Pagi',
        session_id: sessionId || (activityId === 'act-7' ? 'ses-setoran-malam' : 'ses-setoran-pagi'),
        operational_date: targetOperationalDate,
        submitted_at: nowIso,
        status: newStatus,
        attendance_type: 'hadir',
        photo_path: student.avatar_url || '',
        latitude: 0,
        longitude: 0,
        gps_accuracy_m: 0,
        location_captured_at: nowIso,
        distance_from_site_m: 0,
        is_verified: status === 'lancar' || status === 'perlu_diulang',
        tahfidz_mode: targetMode,
        tahfidz_juz: targetJuz,
        tahfidz_halaman: targetHalaman,
        tahfidz_halaman_end: targetHalamanEnd,
        tahfidz_class: tahfidzClass,
        tahfidz_ustadz_name: currentUser.full_name,
        tahfidz_status: status,
        tahfidz_validated_by: currentUser.id,
        tahfidz_validated_by_name: currentUser.full_name,
        tahfidz_validated_at: nowIso,
        tahfidz_validation_note: note,
      };

      setAttendanceRecords((prev) => [newRecord, ...prev]);

      const audit: AuditLog = {
        id: `aud-${Date.now()}`,
        actor_id: currentUser.id,
        actor_name: currentUser.full_name,
        action: 'MANUAL_TAHFIDZ_ENTRY',
        entity_type: 'attendance_record',
        entity_id: newRecId,
        after_data: newRecord as unknown as Record<string, unknown>,
        reason: note || `Input setoran tahfidz manual untuk ${student.full_name}`,
        created_at: nowIso,
      };
      setAuditLogs((prev) => [audit, ...prev]);

      const supabase = getSupabase();
      if (supabase && isSupabaseConnected) {
        try {
          await supabase.from('attendance_records').insert(newRecord);
          await supabase.from('audit_logs').insert(audit);
        } catch (err) {
          console.warn('Failed to insert Supabase tahfidz record:', err);
        }
      }

      return {
        success: true,
        message: `Setoran santri ${student.full_name} berhasil dicatat & divalidasi (${status === 'lancar' ? 'Lancar' : status === 'perlu_diulang' ? 'Perlu Diulang' : 'Tidak Lancar'}).`,
      };
    }

    const targetMode = mode || record.tahfidz_mode || 'ziyadah';
    const targetJuz = juz !== undefined ? juz : record.tahfidz_juz;
    const targetHalaman = halaman !== undefined ? halaman : record.tahfidz_halaman;
    const targetHalamanEnd =
      halamanEnd !== undefined
        ? halamanEnd
        : (record.tahfidz_halaman_end || targetHalaman);

    const newStatus: AttendanceStatus =
      status === 'lancar' || status === 'perlu_diulang'
        ? 'hadir_valid'
        : status === 'tidak_lancar'
          ? 'alpa'
          : record.status;

    const updated = attendanceRecords.map((r) => {
      if (r.id === recordId) {
        return {
          ...r,
          status: newStatus,
          is_verified: status === 'lancar' || status === 'perlu_diulang',
          tahfidz_mode: targetMode,
          tahfidz_juz: targetJuz,
          tahfidz_halaman: targetHalaman,
          tahfidz_halaman_end: targetHalamanEnd,
          tahfidz_status: status,
          tahfidz_validated_by: currentUser.id,
          tahfidz_validated_by_name: currentUser.full_name,
          tahfidz_validated_at: nowIso,
          tahfidz_validation_note: note || r.tahfidz_validation_note,
        };
      }
      return r;
    });

    setAttendanceRecords(updated);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'VALIDATE_TAHFIDZ',
      entity_type: 'attendance_record',
      entity_id: recordId,
      before_data: {
        tahfidz_mode: record.tahfidz_mode,
        tahfidz_status: record.tahfidz_status,
        tahfidz_juz: record.tahfidz_juz,
        tahfidz_halaman: record.tahfidz_halaman,
        tahfidz_halaman_end: record.tahfidz_halaman_end,
      },
      after_data: {
        tahfidz_mode: targetMode,
        tahfidz_status: status,
        tahfidz_juz: targetJuz,
        tahfidz_halaman: targetHalaman,
        tahfidz_halaman_end: targetHalamanEnd,
        note,
      },
      reason: note || `Validasi setoran tahfidz santri ${record.student_name}: ${status}`,
      created_at: nowIso,
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('attendance_records')
          .update({
            status: newStatus,
            is_verified: status === 'lancar' || status === 'perlu_diulang',
            tahfidz_mode: targetMode,
            tahfidz_juz: targetJuz,
            tahfidz_halaman: targetHalaman,
            tahfidz_halaman_end: targetHalamanEnd,
            tahfidz_status: status,
            tahfidz_validated_by: currentUser.id,
            tahfidz_validated_by_name: currentUser.full_name,
            tahfidz_validated_at: nowIso,
            tahfidz_validation_note: note || null,
          })
          .eq('id', recordId);

        await supabase.from('audit_logs').insert(audit);
      } catch (err) {
        console.warn('Failed to update Supabase tahfidz validation:', err);
      }
    }

    const halStr =
      targetHalaman && targetHalamanEnd && targetHalamanEnd !== targetHalaman
        ? ` Hal ${targetHalaman}-${targetHalamanEnd}`
        : targetHalaman
          ? ` Hal ${targetHalaman}`
          : '';

    return {
      success: true,
      message: `Setoran ${record.student_name} (${targetMode === 'murojaah' ? 'Murojaah' : 'Ziyadah'} ${targetJuz ? `Juz ${targetJuz}` : ''
        }${halStr}) berhasil divalidasi!`,
    };
  };

  // Menghapus/reset data absensi santri pada kegiatan tertentu (untuk keperluan retake absen)
  const deleteSantriAttendance = async (
    recordId: string
  ): Promise<{ success: boolean; message: string }> => {
    const record = attendanceRecords.find((r) => r.id === recordId);
    if (!record) {
      return { success: false, message: 'Data absensi tidak ditemukan.' };
    }

    // Pastikan hanya santri pemilik atau musyrif/admin yang bisa menghapus
    const isOwner = currentUser.id === record.student_id;
    const isStaff = currentUser.role === 'admin' || currentUser.role === 'musyrif';
    if (!isOwner && !isStaff) {
      return { success: false, message: 'Anda tidak memiliki hak akses untuk menghapus presensi ini.' };
    }

    const nowIso = effectiveTime.toISOString();

    // Hapus dari state memori lokal (hanya catatan kegiatan ini yang dihapus)
    setAttendanceRecords((prev) => prev.filter((r) => r.id !== recordId));

    // Audit log penghapusan untuk retake
    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'RETAKE_ATTENDANCE',
      entity_type: 'attendance_record',
      entity_id: recordId,
      before_data: {
        id: record.id,
        activity_id: record.activity_id,
        activity_name: record.activity_name,
        operational_date: record.operational_date,
        student_id: record.student_id,
        student_name: record.student_name,
        status: record.status,
      },
      after_data: null,
      reason: `Santri / Pengguna menghapus presensi untuk retake (ambil ulang) absensi kegiatan ${record.activity_name}`,
      created_at: nowIso,
    };
    setAuditLogs((prev) => [audit, ...prev]);

    // Hapus dari Supabase jika terhubung
    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        const { error } = await supabase
          .from('attendance_records')
          .delete()
          .eq('id', recordId);

        if (error) {
          console.warn('Gagal menghapus catatan presensi di Supabase:', error);
        }

        await supabase.from('audit_logs').insert(audit);
      } catch (err) {
        console.warn('Exception deleting attendance record in Supabase:', err);
      }
    }

    return {
      success: true,
      message: `Presensi kegiatan ${record.activity_name} berhasil dihapus. Silakan ambil ulang absensi Anda.`,
    };
  };

  // Student management with real credential support (Username/Email & Password)
  const addStudent = async (studentData: Omit<Profile, 'id' | 'created_at'> & { password?: string }) => {
    const rawPass = studentData.password?.trim() || studentData.password_hash || 'password123';
    const cleanStudentNumber = studentData.student_number?.trim() || '';
    const cleanEmail =
      studentData.email?.trim().toLowerCase() ||
      `${cleanStudentNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}@santri.nurulfalah.ac.id`;

    const newStudent: Profile = {
      ...studentData,
      id: `usr-santri-${Date.now()}`,
      role: 'santri',
      email: cleanEmail,
      student_number: cleanStudentNumber,
      password_hash: rawPass,
      is_active: studentData.is_active !== undefined ? studentData.is_active : true,
      created_at: effectiveTime.toISOString(),
    };
    delete (newStudent as any).password;

    setProfiles((prev) => [...prev, newStudent]);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'CREATE_STUDENT',
      entity_type: 'profile',
      entity_id: newStudent.id,
      after_data: {
        full_name: newStudent.full_name,
        student_number: newStudent.student_number,
        email: newStudent.email,
      },
      reason: 'Penambahan data & akun santri baru',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('profiles').insert(newStudent);
      } catch (err) {
        console.warn('Supabase insert profile failed:', err);
      }
    }
  };

  const updateStudent = async (student: Profile & { password?: string }) => {
    const rawPass = student.password?.trim();
    const cleanStudent: Profile = {
      ...student,
      email: student.email?.trim().toLowerCase() || student.email,
      password_hash: rawPass ? rawPass : student.password_hash || 'password123',
    };
    delete (cleanStudent as any).password;

    setProfiles((prev) => prev.map((p) => (p.id === cleanStudent.id ? cleanStudent : p)));
    setAttendanceRecords((prev) =>
      prev.map((rec) =>
        rec.student_id === cleanStudent.id
          ? {
            ...rec,
            student_name: cleanStudent.full_name,
            student_number: cleanStudent.student_number,
            group_name: cleanStudent.group_name,
          }
          : rec
      )
    );
    if (currentUser.id === cleanStudent.id) {
      setCurrentUserState(cleanStudent);
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(cleanStudent));
      setSessionCookie(cleanStudent);
    }

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'UPDATE_STUDENT',
      entity_type: 'profile',
      entity_id: cleanStudent.id,
      after_data: {
        full_name: cleanStudent.full_name,
        email: cleanStudent.email,
        student_number: cleanStudent.student_number,
        group_name: cleanStudent.group_name,
        password_changed: Boolean(rawPass),
      },
      reason: rawPass ? 'Perubahan biodata & kata sandi santri' : 'Pembaruan data santri',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('profiles').update(cleanStudent).eq('id', cleanStudent.id);
        if (rawPass && currentUser.id === cleanStudent.id) {
          try {
            await supabase.auth.updateUser({ password: rawPass });
          } catch (authErr) {
            console.warn('Supabase auth updateUser warning:', authErr);
          }
        }
      } catch (err) {
        console.warn('Supabase update profile failed:', err);
      }
    }
  };

  // Self-update username & password for the logged-in user (Musyrif, Admin, or Santri)
  const updateCurrentUserCredentials = async (data: {
    fullName?: string;
    nickname?: string;
    email?: string;
    newPassword?: string;
    phone?: string;
    studentNumber?: string;
    groupName?: string;
    generation?: string | number;
    classTahfidzPagi?: string;
    classTahfidzMalam?: string;
    lid?: string;
  }): Promise<{ success: boolean; message: string }> => {
    if (!currentUser || currentUser.id === 'guest') {
      return { success: false, message: 'Anda belum masuk ke akun.' };
    }

    const updatedProfile: Profile = {
      ...currentUser,
      full_name: data.fullName?.trim() || currentUser.full_name,
      nickname: data.nickname !== undefined ? data.nickname.trim() : currentUser.nickname,
      email: data.email?.trim().toLowerCase() || currentUser.email,
      phone: data.phone !== undefined ? data.phone.trim() : currentUser.phone,
      student_number: data.studentNumber !== undefined ? data.studentNumber.trim() : currentUser.student_number,
      group_name: data.groupName !== undefined ? data.groupName.trim() : currentUser.group_name,
      generation: data.generation !== undefined ? data.generation : currentUser.generation,
      class_tahfidz_pagi: data.classTahfidzPagi !== undefined ? data.classTahfidzPagi : currentUser.class_tahfidz_pagi,
      class_tahfidz_malam: data.classTahfidzMalam !== undefined ? data.classTahfidzMalam : currentUser.class_tahfidz_malam,
      lid: data.lid !== undefined ? data.lid.trim() : currentUser.lid,
      password_hash: data.newPassword?.trim() ? data.newPassword.trim() : currentUser.password_hash || 'password123',
    };

    setCurrentUserState(updatedProfile);
    setProfiles((prev) => prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p)));
    setAttendanceRecords((prev) =>
      prev.map((rec) =>
        rec.student_id === updatedProfile.id
          ? {
            ...rec,
            student_name: updatedProfile.full_name,
            student_number: updatedProfile.student_number,
            group_name: updatedProfile.group_name,
          }
          : rec
      )
    );
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updatedProfile));
    setSessionCookie(updatedProfile);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'UPDATE_CREDENTIALS',
      entity_type: 'profile',
      entity_id: currentUser.id,
      after_data: {
        email: updatedProfile.email,
        full_name: updatedProfile.full_name,
        student_number: updatedProfile.student_number,
        group_name: updatedProfile.group_name,
        password_changed: Boolean(data.newPassword),
      },
      reason: 'Pembaruan data & kredensial akun mandiri',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('profiles')
          .update(updatedProfile)
          .eq('id', currentUser.id);

        if (data.newPassword) {
          try {
            await supabase.auth.updateUser({ password: data.newPassword.trim() });
          } catch (authErr) {
            console.warn('Supabase auth updateUser warning:', authErr);
          }
        }
      } catch (err) {
        console.warn('Failed to update credentials in Supabase:', err);
      }
    }

    return {
      success: true,
      message: 'Data profil santri dan kredensial akun berhasil diperbarui!',
    };
  };

  const toggleStudentStatus = async (id: string) => {
    let nextStatus = false;
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          nextStatus = !p.is_active;
          return { ...p, is_active: nextStatus };
        }
        return p;
      })
    );

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('profiles').update({ is_active: nextStatus }).eq('id', id);
      } catch (err) {
        console.warn('Supabase toggle profile failed:', err);
      }
    }
  };

  // Activity management
  const addActivity = async (actData: Omit<Activity, 'id'>) => {
    const newAct: Activity = {
      ...actData,
      id: `act-${Date.now()}`,
    };
    setActivities((prev) => [...prev, newAct]);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'CREATE_ACTIVITY',
      entity_type: 'activity',
      entity_id: newAct.id,
      after_data: { name: newAct.name, code: newAct.code },
      reason: 'Penambahan kegiatan baru',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('activities').insert(newAct);
      } catch (err) {
        console.warn('Supabase add activity failed:', err);
      }
    }
  };

  const updateActivity = async (activity: Activity) => {
    setActivities((prev) => prev.map((a) => (a.id === activity.id ? activity : a)));

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'UPDATE_ACTIVITY',
      entity_type: 'activity',
      entity_id: activity.id,
      after_data: { name: activity.name, radius_m: activity.radius_m },
      reason: 'Pembaruan konfigurasi jadwal/radius kegiatan',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('activities').update(activity).eq('id', activity.id);
      } catch (err) {
        console.warn('Supabase update activity failed:', err);
      }
    }
  };

  const updateGeotagLocation = async (params: {
    latitude: number;
    longitude: number;
    radiusM?: number;
    activityIds?: string[];
  }): Promise<{ success: boolean; message: string; updatedCount: number }> => {
    const targetIds = params.activityIds || activities.map((a) => a.id);
    const updatedActivities = activities.map((act) => {
      if (targetIds.includes(act.id)) {
        return {
          ...act,
          location_lat: params.latitude,
          location_lng: params.longitude,
          ...(params.radiusM ? { radius_m: params.radiusM } : {}),
        };
      }
      return act;
    });

    setActivities(updatedActivities);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'UPDATE_GEOTAG',
      entity_type: 'activity',
      entity_id: targetIds.join(','),
      after_data: {
        latitude: params.latitude,
        longitude: params.longitude,
        radius_m: params.radiusM,
        updatedCount: targetIds.length,
      },
      reason: `Musyrif memperbarui titik lokasi geotag presensi GPS (${targetIds.length} kegiatan)`,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        for (const act of updatedActivities) {
          if (targetIds.includes(act.id)) {
            await supabase
              .from('activities')
              .update({
                location_lat: params.latitude,
                location_lng: params.longitude,
                ...(params.radiusM ? { radius_m: params.radiusM } : {}),
              })
              .eq('id', act.id);
          }
        }
      } catch (err) {
        console.warn('Supabase update geotag failed:', err);
      }
    }

    return {
      success: true,
      message: `Berhasil memperbarui koordinat geotag presensi untuk ${targetIds.length} kegiatan pondok!`,
      updatedCount: targetIds.length,
    };
  };

  // ── SPP & Financial Transactions Management ──
  const updateSppSettings = async (newSettings: Partial<SppSettings>) => {
    const updated: SppSettings = {
      ...sppSettings,
      ...newSettings,
      updated_at: new Date().toISOString(),
      updated_by: currentUser.full_name || 'Musyrif',
    };
    setSppSettings(updated);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'UPDATE_SPP_SETTINGS',
      entity_type: 'spp_settings',
      entity_id: 'default',
      after_data: {
        monthly_amount: updated.monthly_amount,
        bank_name: updated.bank_name,
        bank_account_number: updated.bank_account_number,
      },
      reason: 'Pembaruan nominal atau rekening tujuan SPP',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        const payload: Record<string, any> = {
          id: 'default',
          monthly_amount: updated.monthly_amount,
          bank_name: updated.bank_name,
          bank_account_number: updated.bank_account_number,
          bank_account_holder: updated.bank_account_holder,
          qris_image_url: updated.qris_image_url,
          notes: updated.notes,
          updated_at: updated.updated_at,
          updated_by: updated.updated_by,
        };
        if (updated.generation_amounts) {
          payload.generation_amounts = updated.generation_amounts;
        }
        const { error: upsertErr } = await supabase.from('spp_settings').upsert(payload);
        if (upsertErr) {
          delete payload.generation_amounts;
          await supabase.from('spp_settings').upsert(payload);
        }
      } catch (err) {
        console.warn('Supabase update spp_settings error:', err);
      }
    }

    return { success: true, message: 'Tarif & Pengaturan SPP berhasil diperbarui!' };
  };

  const submitSppPayment = async ({
    month,
    year,
    amount,
    paymentDate,
    proofDataUrl,
    notes,
  }: {
    month: number;
    year: number;
    amount: number;
    paymentDate: string;
    proofDataUrl: string;
    notes?: string;
  }) => {
    const storedProofUrl = await uploadSppProofToStorage(proofDataUrl, currentUser.id);
    const expectedAmount = getSppAmountForStudent(currentUser, sppSettings);

    const newPayment: SppPayment = {
      id: `spp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      student_id: currentUser.id,
      student_name: currentUser.full_name,
      student_number: currentUser.student_number,
      group_name: currentUser.group_name,
      month,
      year,
      amount: amount || expectedAmount,
      payment_date: paymentDate || getWibDateStr(),
      proof_image_url: storedProofUrl,
      notes: notes || '',
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    setSppPayments((prev) => [newPayment, ...prev]);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'SUBMIT_SPP_PAYMENT',
      entity_type: 'spp_payment',
      entity_id: newPayment.id,
      after_data: {
        month,
        year,
        amount: newPayment.amount,
      },
      reason: `Santri mengunggah bukti pembayaran SPP bulan ${INDO_MONTH_NAMES[month]} ${year}`,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('spp_payments').insert([newPayment]);
      } catch (err) {
        console.warn('Supabase insert spp_payment error:', err);
      }
    }

    return {
      success: true,
      message: 'Bukti pembayaran SPP berhasil diunggah! Menunggu konfirmasi musyrif.',
      payment: newPayment,
    };
  };

  const reviewSppPayment = async (
    paymentId: string,
    status: SppPaymentStatus,
    rejectionReason?: string
  ) => {
    const target = sppPayments.find((p) => p.id === paymentId);
    if (!target) return { success: false, message: 'Data pembayaran SPP tidak ditemukan' };

    const reviewedAt = new Date().toISOString();
    const updatedPayments = sppPayments.map((p) => {
      if (p.id !== paymentId) return p;
      return {
        ...p,
        status,
        reviewed_by: currentUser.id,
        reviewed_by_name: currentUser.full_name,
        reviewed_at: reviewedAt,
        rejection_reason: status === 'rejected' ? rejectionReason || 'Bukti transfer tidak sesuai' : undefined,
        updated_at: reviewedAt,
      };
    });
    setSppPayments(updatedPayments);

    const monthLabel = INDO_MONTH_NAMES[target.month] || `Bulan ${target.month}`;

    // Otomatis catat pemasukan kas saat SPP disetujui
    if (status === 'verified') {
      const matchingTx = financialTransactions.find((t) => t.spp_payment_id === target.id);
      if (!matchingTx) {
        const autoTx: FinancialTransaction = {
          id: `tx-spp-${target.id}`,
          type: 'income',
          category: 'SPP Santri Bulanan',
          title: `SPP ${monthLabel} ${target.year} — ${target.student_name}`,
          amount: target.amount,
          transaction_date: target.payment_date || getWibDateStr(),
          description: `Pembayaran SPP ${monthLabel} ${target.year} terverifikasi atas nama ${target.student_name} (${target.student_number || 'Santri'})`,
          proof_image_url: target.proof_image_url,
          spp_payment_id: target.id,
          created_by: currentUser.id,
          created_by_name: currentUser.full_name,
          created_at: reviewedAt,
        };
        setFinancialTransactions((prev) => [autoTx, ...prev]);

        const supabase = getSupabase();
        if (supabase && isSupabaseConnected) {
          try {
            await supabase.from('financial_transactions').insert([autoTx]);
          } catch (e) {
            console.warn('Insert auto financial tx error:', e);
          }
        }
      }
    } else if (status === 'rejected') {
      // Hapus transaksi kas otomatis jika sebelumnya pernah verified lalu ditolak
      setFinancialTransactions((prev) => prev.filter((t) => t.spp_payment_id !== target.id));
      const supabase = getSupabase();
      if (supabase && isSupabaseConnected) {
        try {
          await supabase.from('financial_transactions').delete().eq('spp_payment_id', target.id);
        } catch (e) {
          console.warn('Delete auto financial tx error:', e);
        }
      }
    }

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'REVIEW_SPP_PAYMENT',
      entity_type: 'spp_payment',
      entity_id: paymentId,
      before_data: { status: target.status },
      after_data: { status, rejectionReason },
      reason: status === 'verified' ? 'Musyrif menyetujui bukti SPP' : `Ditolak: ${rejectionReason}`,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase
          .from('spp_payments')
          .update({
            status,
            reviewed_by: currentUser.id,
            reviewed_by_name: currentUser.full_name,
            reviewed_at: reviewedAt,
            rejection_reason: status === 'rejected' ? rejectionReason || 'Bukti transfer tidak sesuai' : null,
            updated_at: reviewedAt,
          })
          .eq('id', paymentId);
      } catch (err) {
        console.warn('Supabase review spp_payment error:', err);
      }
    }

    return {
      success: true,
      message: status === 'verified' ? 'Pembayaran SPP disetujui & otomatis masuk kas pesantren!' : 'Pembayaran SPP ditolak.',
    };
  };

  const addManualSppPayment = async ({
    studentId,
    month,
    year,
    amount,
    paymentDate,
    notes,
  }: {
    studentId: string;
    month: number;
    year: number;
    amount: number;
    paymentDate: string;
    notes?: string;
  }) => {
    const student = profiles.find((p) => p.id === studentId);
    if (!student) return { success: false, message: 'Santri tidak ditemukan.' };

    const paymentId = `spp-tunai-${Date.now()}`;
    const now = new Date().toISOString();
    const monthLabel = INDO_MONTH_NAMES[month] || `Bulan ${month}`;
    const expectedAmount = getSppAmountForStudent(student, sppSettings);

    const newPayment: SppPayment = {
      id: paymentId,
      student_id: student.id,
      student_name: student.full_name,
      student_number: student.student_number,
      group_name: student.group_name,
      month,
      year,
      amount: amount || expectedAmount,
      payment_date: paymentDate || now.split('T')[0],
      proof_image_url: '',
      notes: notes ? `Pembayaran tunai: ${notes}` : 'Pembayaran tunai langsung ke kantor pesantren',
      status: 'verified',
      reviewed_by: currentUser.id,
      reviewed_by_name: currentUser.full_name,
      reviewed_at: now,
      created_at: now,
    };

    const autoTx: FinancialTransaction = {
      id: `tx-${paymentId}`,
      type: 'income',
      category: 'SPP Santri Bulanan',
      title: `SPP ${monthLabel} ${year} — ${student.full_name} (Tunai)`,
      amount: newPayment.amount,
      transaction_date: newPayment.payment_date,
      description: `Pembayaran tunai SPP ${monthLabel} ${year} diterima langsung oleh ${currentUser.full_name}`,
      spp_payment_id: paymentId,
      created_by: currentUser.id,
      created_by_name: currentUser.full_name,
      created_at: now,
    };

    setSppPayments((prev) => [newPayment, ...prev]);
    setFinancialTransactions((prev) => [autoTx, ...prev]);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'ADD_MANUAL_SPP',
      entity_type: 'spp_payment',
      entity_id: paymentId,
      after_data: { student_name: student.full_name, month, year, amount: newPayment.amount },
      reason: `Musyrif mencatat pembayaran SPP tunai langsung untuk ${student.full_name}`,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('spp_payments').insert([newPayment]);
        await supabase.from('financial_transactions').insert([autoTx]);
      } catch (err) {
        console.warn('Supabase manual spp error:', err);
      }
    }

    return {
      success: true,
      message: `Pembayaran tunai SPP ${monthLabel} untuk ${student.full_name} berhasil dicatat & masuk kas!`,
    };
  };

  const addFinancialTransaction = async (
    txData: Omit<FinancialTransaction, 'id' | 'created_at' | 'created_by' | 'created_by_name'>
  ) => {
    const newTx: FinancialTransaction = {
      ...txData,
      id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      created_by: currentUser.id,
      created_by_name: currentUser.full_name,
      created_at: new Date().toISOString(),
    };

    setFinancialTransactions((prev) => [newTx, ...prev]);

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'ADD_FINANCIAL_TRANSACTION',
      entity_type: 'financial_transaction',
      entity_id: newTx.id,
      after_data: {
        type: newTx.type,
        category: newTx.category,
        title: newTx.title,
        amount: newTx.amount,
      },
      reason: `Pencatatan ${newTx.type === 'expense' ? 'pengeluaran' : 'pemasukan'} kas pesantren`,
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('financial_transactions').insert([newTx]);
      } catch (err) {
        console.warn('Supabase insert financial_transaction error:', err);
      }
    }

    return {
      success: true,
      message: `${newTx.type === 'expense' ? 'Pengeluaran' : 'Pemasukan'} kas berhasil dicatat!`,
    };
  };

  const deleteFinancialTransaction = async (id: string) => {
    const target = financialTransactions.find((t) => t.id === id);
    setFinancialTransactions((prev) => prev.filter((t) => t.id !== id));

    const audit: AuditLog = {
      id: `aud-${Date.now()}`,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name,
      action: 'DELETE_FINANCIAL_TRANSACTION',
      entity_type: 'financial_transaction',
      entity_id: id,
      before_data: target ? { title: target.title, amount: target.amount } : null,
      reason: 'Musyrif menghapus catatan transaksi kas',
      created_at: effectiveTime.toISOString(),
    };
    setAuditLogs((prev) => [audit, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('financial_transactions').delete().eq('id', id);
      } catch (err) {
        console.warn('Supabase delete financial_transaction error:', err);
      }
    }

    return { success: true, message: 'Transaksi kas berhasil dihapus.' };
  };

  // Kirim Laporan Piket (Khusus Kebersihan wajib melampirkan bukti foto kamera belakang)
  const submitPiketReport = async ({
    taskKey,
    dateStr,
    category,
    bagian,
    photoDataUrl,
    note,
    studentOverride,
  }: {
    taskKey: string;
    dateStr: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
    photoDataUrl?: string;
    note?: string;
    studentOverride?: { id: string; name: string; nickname?: string };
  }): Promise<{ success: boolean; report?: PiketReport; message: string }> => {
    const isMusyrifManual = Boolean(studentOverride && currentUser.role === 'musyrif');
    if (category === 'kebersihan' && !photoDataUrl && !isMusyrifManual) {
      return {
        success: false,
        message: 'Piket kebersihan wajib melampirkan foto bukti hasil pembersihan (kamera belakang).',
      };
    }

    const nowIso = new Date().toISOString();
    const targetStudentId = studentOverride?.id || currentUser.id;
    const targetStudentName = studentOverride?.name || currentUser.full_name || 'Santri';
    const targetStudentNickname = studentOverride?.nickname || currentUser.nickname;

    let publicPhotoUrl: string | undefined = undefined;
    if (photoDataUrl) {
      publicPhotoUrl = await uploadSelfieToStorage(photoDataUrl, `piket-${targetStudentId}`);
    }

    const reportId = `piket-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newReport: PiketReport = {
      id: reportId,
      taskKey,
      dateStr,
      category,
      bagian,
      studentId: targetStudentId,
      studentName: targetStudentName,
      studentNickname: targetStudentNickname,
      photoUrl: publicPhotoUrl,
      note: note?.trim() || undefined,
      status: 'selesai',
      submittedAt: nowIso,
      ...(isMusyrifManual
        ? {
            reviewedBy: currentUser.id,
            reviewedByName: currentUser.full_name,
            reviewNote: 'Ditandai selesai manual oleh Musyrif',
          }
        : {}),
    };

    setPiketReports((prev) => {
      const filtered = prev.filter((r) => r.taskKey !== taskKey);
      return [newReport, ...filtered];
    });

    const auditEntry: AuditLog = {
      id: reportId,
      actor_id: currentUser.id,
      actor_name: currentUser.full_name || 'Santri',
      action:
        category === 'kebersihan' ? 'PIKET_KEBERSIHAN_SELESAI' : 'PIKET_UBUDIYAH_SELESAI',
      entity_type: 'piket_report',
      entity_id: taskKey,
      before_data: null,
      after_data: newReport as unknown as Record<string, unknown>,
      reason:
        note?.trim() ||
        `${targetStudentNickname || targetStudentName} menyelesaikan piket ${category} (${bagian}) pada ${dateStr}.`,
      created_at: nowIso,
    };
    setAuditLogs((prev) => [auditEntry, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('audit_logs').insert({
          id: auditEntry.id,
          actor_id: currentUser.id,
          action: auditEntry.action,
          entity_type: auditEntry.entity_type,
          entity_id: auditEntry.entity_id,
          before_data: null,
          after_data: newReport,
          reason: auditEntry.reason,
          created_at: nowIso,
        });
      } catch (err) {
        console.warn('Gagal menyinkronkan laporan piket ke Supabase:', err);
      }
    }

    return {
      success: true,
      report: newReport,
      message:
        category === 'kebersihan'
          ? `Alhamdulillah! Bukti foto piket ${bagian} berhasil dikirim.`
          : `Alhamdulillah! Piket ${bagian} telah dikonfirmasi selesai.`,
    };
  };

  // Reset / Minta Ulang Foto Piket (oleh Musyrif atau pembatalan konfirmasi)
  const resetPiketReport = async ({
    taskKey,
    dateStr,
    category,
    bagian,
    reason,
  }: {
    taskKey: string;
    dateStr: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
    reason?: string;
  }): Promise<{ success: boolean; message: string }> => {
    const nowIso = new Date().toISOString();
    const existing = piketReports.find((r) => r.taskKey === taskKey);
    const resetId = `piket-reset-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    const rejectedReport: PiketReport = {
      id: resetId,
      taskKey,
      dateStr,
      category,
      bagian,
      studentId: existing?.studentId || currentUser.id,
      studentName: existing?.studentName || currentUser.full_name || 'Santri',
      studentNickname: existing?.studentNickname,
      photoUrl: existing?.photoUrl,
      status: 'ditolak',
      submittedAt: nowIso,
      reviewedBy: currentUser.id,
      reviewedByName: currentUser.full_name || 'Musyrif',
      reviewNote: reason?.trim() || 'Diminta ulang oleh Musyrif. Mohon kirim foto bukti baru.',
    };

    setPiketReports((prev) => {
      const filtered = prev.filter((r) => r.taskKey !== taskKey);
      return [rejectedReport, ...filtered];
    });

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('audit_logs').insert({
          id: resetId,
          actor_id: currentUser.id,
          action: 'PIKET_REPORT_RESET',
          entity_type: 'piket_report',
          entity_id: taskKey,
          before_data: existing || null,
          after_data: rejectedReport,
          reason: rejectedReport.reviewNote,
          created_at: nowIso,
        });
      } catch (err) {
        console.warn('Gagal menyinkronkan reset piket ke Supabase:', err);
      }
    }

    return {
      success: true,
      message: `Status piket ${bagian} telah direset. Santri diminta mengirim ulang bukti.`,
    };
  };

  return (
    <StoreContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        isAuthenticated,
        isLoadingAuth,
        isSyncingData,
        isSupabaseConnected,
        supabaseStatusMessage,
        login,
        register,
        logout,
        checkConnection,
        saveConnectionConfig,
        profiles,
        activities,
        attendanceRecords,
        attendanceSessions,
        openAttendanceSession,
        closeAttendanceSession,
        cancelActivitySession,
        auditLogs,
        piketReports,
        submitPiketReport,
        resetPiketReport,
        sppSettings,
        sppPayments,
        financialTransactions,
        effectiveTime,
        getLastTahfidzRecord,
        submitAttendance,
        submitMultiPermission,
        reviewPermission,
        correctAttendance,
        submitManualBatchAttendance,
        updateStudentMonthlyAttendance,
        verifyDiscrepancy,
        validateTahfidzSetoran,
        deleteSantriAttendance,
        addStudent,
        updateStudent,
        updateCurrentUserCredentials,
        toggleStudentStatus,
        addActivity,
        updateActivity,
        updateGeotagLocation,
        updateSppSettings,
        submitSppPayment,
        reviewSppPayment,
        addManualSppPayment,
        addFinancialTransaction,
        deleteFinancialTransaction,
        theme,
        toggleTheme,
        setTheme,
        resetToDefaultData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}
