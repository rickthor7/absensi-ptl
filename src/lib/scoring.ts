import { AttendanceRecord, Profile, Activity, AttendanceSession } from '@/types';
import {
  getActivitiesForDate,
  getWibDateStr,
  getWibTimeParts,
  timeStringToMinutes,
} from '@/lib/schedule';

export interface ActivityBreakdown {
  activityId: string;
  activityName: string;
  activityCode: string;
  hadir: number;
  izin: number;
  alpa: number;
  score: number;
  sessions: number;
  percentage: number;
}

export interface StudentMonthlyScore {
  student: Profile;
  hadirCount: number;      // Bobot 1
  izinCount: number;       // Bobot 0.5
  alpaCount: number;       // Bobot 0
  totalSessions: number;
  totalScore: number;      // (hadir * 1) + (izin * 0.5)
  scorePercentage: number; // (totalScore / totalSessions) * 100
  isWarning: boolean;      // scorePercentage < 70
  activityScores: Record<string, ActivityBreakdown>;
}

export interface GlobalMonthlyStats {
  monthKey: string;             // e.g. "2026-10"
  monthLabel: string;           // e.g. "Oktober 2026"
  totalStudents: number;
  averageScorePercentage: number;
  warningCount: number;
  tierSangatBaikCount: number;  // >= 85%
  tierCukupCount: number;       // 70% - 84.9%
  tierPeringatanCount: number;  // < 70%
  activityStats: {
    activityId: string;
    activityName: string;
    activityCode: string;
    hadirCount: number;
    izinCount: number;
    alpaCount: number;
    totalSessions: number;
    averageScore: number;
    rate: number;
  }[];
  studentScores: StudentMonthlyScore[];
  warningStudents: StudentMonthlyScore[];
}

/**
 * Menentukan apakah suatu sesi kegiatan pada tanggal tertentu berstatus AKTIF atau LIBUR/KOSONG.
 *
 * Aturan Sistem:
 * 1. Dianggap AKTIF jika Musyrif membuka sesi presensi (tercatat di attendanceSessions).
 * 2. Penyesuaian data awal/riwayat: Dianggap AKTIF jika ada minimal satu santri yang absen HADIR
 *    valid pada tanggal & kegiatan tersebut.
 * 3. Jika Musyrif tidak membuka sesi dan tidak ada santri yang hadir (meski ada data santri yang mengajukan izin),
 *    maka kegiatan dianggap LIBUR / KOSONG dan TIDAK masuk ke perhitungan sesi aktif.
 */
/**
 * Tanggal data awal uji coba yang dikecualikan dari perhitungan kegiatan aktif.
 * HANYA berlaku untuk 11, 12, 13 November 2026 (bukan bulan Desember dst.).
 */
export const EXCLUDED_INITIAL_DATES = new Set(['2026-11-11', '2026-11-12', '2026-11-13']);

export function isExcludedInitialDate(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  return EXCLUDED_INITIAL_DATES.has(dateStr.substring(0, 10));
}

export function isAutoAlpaPlaceholder(rec: AttendanceRecord): boolean {
  return (
    rec.id.startsWith('att-alpa-') ||
    Boolean(rec.review_note?.includes('Otomatis Alpa')) ||
    (rec.status === 'alpa' && rec.santri_status === 'belum_absen')
  );
}

/**
 * Memilih 1 record terbaik jika terdapat lebih dari 1 record pada (santri, kegiatan, tanggal) yang sama.
 * Menjamin record Hadir / Izin / koreksi manual Musyrif tidak pernah kalah oleh placeholder 'Otomatis Alpa'.
 */
export function pickBestAttendanceRecord(matches: AttendanceRecord[]): AttendanceRecord | undefined {
  if (!matches || matches.length === 0) return undefined;
  if (matches.length === 1) return matches[0];

  const rank = (r: AttendanceRecord): number => {
    if (isAutoAlpaPlaceholder(r)) return 0;
    const cat = classifyAttendanceRecord(r);
    if (r.musyrif_status) {
      return cat === 'hadir' ? 5 : cat === 'izin' ? 4 : 3;
    }
    if (cat === 'hadir') return 4;
    if (cat === 'izin') return 3;
    return 1;
  };

  return [...matches].sort((a, b) => {
    const diff = rank(b) - rank(a);
    if (diff !== 0) return diff;
    return new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime();
  })[0];
}

/**
 * Klasifikasi konsisten untuk setiap record presensi: 'hadir' | 'izin' | 'alpa'.
 * Memprioritaskan status eksplisit ('izin_disetujui' / 'izin_diajukan' / 'alpa' / 'izin_ditolak')
 * agar santri yang izinnya disetujui TIDAK PERNAH salah terhitung sebagai Hadir.
 */
export function classifyAttendanceRecord(rec: AttendanceRecord): 'hadir' | 'izin' | 'alpa' {
  // 1. Cek status IZIN eksplisit lebih dulu
  if (
    rec.status === 'izin_disetujui' ||
    rec.status === 'izin_diajukan' ||
    rec.musyrif_status === 'izin' ||
    (rec.attendance_type === 'izin' &&
      rec.status !== 'izin_ditolak' &&
      rec.status !== 'alpa' &&
      rec.status !== 'hadir_valid')
  ) {
    return 'izin';
  }

  // 2. Cek status ALPA / Ditolak eksplisit
  if (
    rec.status === 'alpa' ||
    rec.status === 'izin_ditolak' ||
    rec.status === 'ditolak_lokasi' ||
    rec.musyrif_status === 'alpa'
  ) {
    return 'alpa';
  }

  // 3. Cek status HADIR
  if (
    rec.status === 'hadir_valid' ||
    rec.musyrif_status === 'hadir' ||
    rec.attendance_type === 'hadir'
  ) {
    return 'hadir';
  }

  return 'alpa';
}

export function isActivitySessionActive(
  activityId: string,
  dateStr: string,
  allAttendanceRecords: AttendanceRecord[],
  attendanceSessions: AttendanceSession[] = []
): boolean {
  // Pengecualian data awal: HANYA 11, 12, 13 November 2026
  if (isExcludedInitialDate(dateStr)) {
    return false;
  }

  // 1. Cek sesi yang benar-benar dibuka oleh musyrif (durasi > 0 menit; abaikan sesi placeholder 0 menit dari pengajuan izin)
  const hasMusyrifSession = attendanceSessions.some((s) => {
    if (s.activity_id !== activityId) return false;
    const sDate =
      s.operational_date?.substring(0, 10) || (s.opens_at ? getWibDateStr(s.opens_at) : '');
    if (sDate !== dateStr) return false;
    const opensMs = s.opens_at ? new Date(s.opens_at).getTime() : 0;
    const closesMs = s.closes_at ? new Date(s.closes_at).getTime() : 0;
    // Sesi placeholder dari izin punya opens_at === closes_at (durasi 0), jangan dianggap dibuka Musyrif
    if (opensMs && closesMs && closesMs <= opensMs) return false;
    return true;
  });
  if (hasMusyrifSession) return true;

  // 2. Cek apakah ada santri yang hadir valid pada kegiatan & tanggal ini
  const hasHadir = allAttendanceRecords.some((r) => {
    if (r.activity_id !== activityId) return false;
    const rDate = r.operational_date?.substring(0, 10) || getWibDateStr(r.submitted_at);
    if (rDate !== dateStr) return false;

    return classifyAttendanceRecord(r) === 'hadir';
  });

  return hasHadir;
}

/**
 * Mengecek apakah suatu sesi presensi pada tanggal tertentu SAAT INI MASIH DIBUKA
 * (status === 'open' dan waktu closes_at belum lewat).
 * Selama sesi masih dibuka, santri yang belum absen TIDAK boleh langsung ditandai Alpa.
 */
export function isActivitySessionOpen(
  activityId: string,
  dateStr: string,
  attendanceSessions: AttendanceSession[] = [],
  now: Date = new Date()
): boolean {
  return attendanceSessions.some((s) => {
    if (s.activity_id !== activityId) return false;
    const sDate =
      s.operational_date?.substring(0, 10) || (s.opens_at ? getWibDateStr(s.opens_at) : '');
    if (sDate !== dateStr) return false;
    if (s.status !== 'open') return false;
    const closesMs = new Date(s.closes_at).getTime();
    return !isNaN(closesMs) && closesMs > now.getTime();
  });
}

export interface StudentAttendanceSummary {
  hadirCount: number;
  izinCount: number;
  alpaCount: number;
  reviewCount: number;
  totalKegiatan: number;
  poinHadir: number;
  poinIzin: number;
  totalPoin: number;
  scorePercentage: number;
  isSafe: boolean;
}

/**
 * Menghitung ringkasan kehadiran santri untuk bulan tertentu.
 * Digunakan serentak di Beranda, Kalender, Riwayat, Laporan, dan Raport.
 */
export function calculateStudentAttendanceSummary({
  studentId,
  monthFilter,
  activities,
  attendanceRecords,
  attendanceSessions = [],
  effectiveTimeOverride,
}: {
  studentId: string;
  monthFilter: string;
  activities: Activity[];
  attendanceRecords: AttendanceRecord[];
  attendanceSessions?: AttendanceSession[];
  effectiveTimeOverride?: Date;
}): StudentAttendanceSummary {
  const now = effectiveTimeOverride || new Date();
  const currentWibStr = getWibDateStr(now);
  const currentMonthWib = currentWibStr.substring(0, 7);
  const currentWibTime = getWibTimeParts(now);
  const currentMinutesWib = currentWibTime.hours * 60 + currentWibTime.minutes;

  const [yearStr, monthStr] = monthFilter.split('-');
  const y = parseInt(yearStr, 10);
  const m = parseInt(monthStr, 10);
  const totalDaysInMonth = new Date(y, m, 0).getDate();

  let maxDayToCheck = 0;
  if (monthFilter < currentMonthWib) {
    maxDayToCheck = totalDaysInMonth;
  } else if (monthFilter === currentMonthWib) {
    maxDayToCheck = parseInt(currentWibStr.substring(8, 10), 10);
  } else {
    maxDayToCheck = 0;
  }

  // Cari sesi yang benar-benar aktif / diadakan
  const activeSessions: { dateStr: string; activity: Activity }[] = [];
  for (let d = 1; d <= maxDayToCheck; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateStr = `${monthFilter}-${dayStr}`;
    const scheduledActs = getActivitiesForDate(activities, dateStr);

    for (const act of scheduledActs) {
      // Sesi kegiatan langsung dihitung jika aktif (dibuka oleh musyrif atau ada santri hadir)
      const isActive = isActivitySessionActive(act.id, dateStr, attendanceRecords, attendanceSessions);
      if (!isActive) continue;

      activeSessions.push({ dateStr, activity: act });
    }
  }

  const studentRecords = attendanceRecords.filter((r) => {
    if (r.student_id !== studentId) return false;
    const rDate = r.operational_date?.substring(0, 10) || getWibDateStr(r.submitted_at);
    return rDate.startsWith(monthFilter);
  });

  let hadirCount = 0;
  let izinCount = 0;
  let alpaCount = 0;

  for (const session of activeSessions) {
    const matchingRecs = studentRecords.filter((r) => {
      const rDate = r.operational_date?.substring(0, 10) || getWibDateStr(r.submitted_at);
      return rDate === session.dateStr && r.activity_id === session.activity.id;
    });
    const rec = pickBestAttendanceRecord(matchingRecs);

    if (rec) {
      const cat = classifyAttendanceRecord(rec);
      if (cat === 'hadir') {
        hadirCount++;
      } else if (cat === 'izin') {
        izinCount++;
      } else {
        alpaCount++;
      }
    } else {
      // Jika sesi saat ini MASIH DIBUKA (timer belum habis/belum ditutup), jangan langsung hitung Alpa
      if (isActivitySessionOpen(session.activity.id, session.dateStr, attendanceSessions, now)) {
        continue;
      }
      // Sesi sudah ditutup/berakhir tetapi santri tidak hadir dan tidak izin -> ALPA
      alpaCount++;
    }
  }

  const totalKegiatan = hadirCount + izinCount + alpaCount;
  const poinHadir = hadirCount * 1.0;
  const poinIzin = izinCount * 0.5;
  const totalPoin = poinHadir + poinIzin;
  const scorePercentage =
    totalKegiatan > 0 ? Math.round((totalPoin / totalKegiatan) * 1000) / 10 : 100;

  const reviewCount = studentRecords.filter((r) => {
    const rDate = r.operational_date?.substring(0, 10) || getWibDateStr(r.submitted_at);
    if (isExcludedInitialDate(rDate)) return false;
    return r.status === 'izin_diajukan' || r.status === 'perlu_tinjauan';
  }).length;

  return {
    hadirCount,
    izinCount,
    alpaCount,
    reviewCount,
    totalKegiatan,
    poinHadir,
    poinIzin,
    totalPoin,
    scorePercentage,
    isSafe: scorePercentage >= 70,
  };
}

/**
 * Menghitung nilai skor absensi bulanan berdasarkan bobot PRD:
 * - Hadir = 1 poin
 * - Izin = 0.5 poin
 * - Alpa / Ditolak / Tidak Absen = 0 poin
 * Aturan: Hanya sesi kegiatan yang AKTIF (dibuka musyrif atau ada santri hadir) yang dievaluasi.
 * Sesi yang tidak dibuka dan tidak ada santri hadir dianggap LIBUR / KOSONG.
 */
export function calculateMonthlyScores(
  profiles: Profile[],
  activities: Activity[],
  attendanceRecords: AttendanceRecord[],
  monthFilter: string, // Format "YYYY-MM", e.g. "2026-10"
  effectiveTimeOverride?: Date,
  attendanceSessions: AttendanceSession[] = []
): GlobalMonthlyStats {
  const santriList = profiles.filter((p) => p.role === 'santri');

  // Filter record sesuai bulan
  const monthRecords = attendanceRecords.filter((r) =>
    r.operational_date?.startsWith(monthFilter)
  );

  // Month label in Indonesian
  const [yearStr, monthStr] = monthFilter.split('-');
  const monthNames = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const monthIndex = parseInt(monthStr, 10) - 1;
  const monthLabel = `${monthNames[monthIndex] || monthStr} ${yearStr}`;

  // Tentukan batas hari yang telah lewat di bulan ini dalam waktu WIB
  const now = effectiveTimeOverride || new Date();
  const currentWibStr = getWibDateStr(now);
  const currentMonthWib = currentWibStr.substring(0, 7);
  const currentWibTime = getWibTimeParts(now);
  const currentMinutesWib = currentWibTime.hours * 60 + currentWibTime.minutes;

  const y = parseInt(yearStr, 10);
  const m = parseInt(monthStr, 10);
  const totalDaysInMonth = new Date(y, m, 0).getDate();

  // Hari-hari yang telah lewat atau sedang berjalan dalam bulan filter
  let maxDayToCheck = 0;
  if (monthFilter < currentMonthWib) {
    maxDayToCheck = totalDaysInMonth; // Bulan lampau: seluruh hari dihitung
  } else if (monthFilter === currentMonthWib) {
    maxDayToCheck = parseInt(currentWibStr.substring(8, 10), 10); // Bulan berjalan: hingga hari ini
  } else {
    maxDayToCheck = 0; // Bulan masa depan
  }

  // Bangun daftar sesi AKTIF lampau dalam bulan ini (hanya jika dibuka musyrif atau ada santri hadir)
  const pastSessionsInMonth: { dateStr: string; activity: Activity }[] = [];
  for (let d = 1; d <= maxDayToCheck; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateStr = `${monthFilter}-${dayStr}`;
    const scheduledActs = getActivitiesForDate(activities, dateStr);

    for (const act of scheduledActs) {
      // Sesi langsung dihitung ke rekap bulanan jika aktif (dibuka musyrif atau ada santri hadir)
      const isActive = isActivitySessionActive(act.id, dateStr, attendanceRecords, attendanceSessions);
      if (!isActive) continue;

      pastSessionsInMonth.push({ dateStr, activity: act });
    }
  }

  // Hitung skor per santri
  const studentScores: StudentMonthlyScore[] = santriList.map((st) => {
    const studentRecords = monthRecords.filter((r) => r.student_id === st.id);

    let hadirCount = 0;
    let izinCount = 0;
    let alpaCount = 0;

    const activityScores: Record<string, ActivityBreakdown> = {};
    activities.forEach((act) => {
      activityScores[act.id] = {
        activityId: act.id,
        activityName: act.name,
        activityCode: act.code,
        hadir: 0,
        izin: 0,
        alpa: 0,
        score: 0,
        sessions: 0,
        percentage: 100,
      };
    });

    // Set untuk menandai record presensi yang sudah dicocokkan dengan sesi terjadwal
    const matchedRecordIds = new Set<string>();

    // 1. Evaluasi seluruh sesi terjadwal yang telah lewat dalam bulan ini
    for (const session of pastSessionsInMonth) {
      const actId = session.activity.id;
      if (!activityScores[actId]) {
        activityScores[actId] = {
          activityId: actId,
          activityName: session.activity.name,
          activityCode: session.activity.code,
          hadir: 0,
          izin: 0,
          alpa: 0,
          score: 0,
          sessions: 0,
          percentage: 100,
        };
      }

      // Cari apakah santri memiliki record presensi pada sesi ini (prioritaskan Hadir/Izin di atas auto-alpa)
      const matchingRecs = studentRecords.filter(
        (r) =>
          r.activity_id === actId &&
          (r.operational_date?.substring(0, 10) === session.dateStr ||
           r.session_id?.includes(session.dateStr))
      );
      const rec = pickBestAttendanceRecord(matchingRecs);

      if (rec) {
        matchingRecs.forEach((mr) => matchedRecordIds.add(mr.id));
        const cat = classifyAttendanceRecord(rec);

        if (cat === 'hadir') {
          hadirCount += 1;
          activityScores[actId].hadir += 1;
        } else if (cat === 'izin') {
          izinCount += 1;
          activityScores[actId].izin += 1;
        } else {
          alpaCount += 1;
          activityScores[actId].alpa += 1;
        }
      } else {
        // Jika sesi saat ini MASIH DIBUKA (timer belum habis/belum ditutup), jangan langsung hitung Alpa
        if (isActivitySessionOpen(actId, session.dateStr, attendanceSessions, now)) {
          continue;
        }
        // SANTRI TIDAK ABSEN PADA SESI YANG SUDAH DITUTUP: OTOMATIS ALPA!
        alpaCount += 1;
        activityScores[actId].alpa += 1;
      }
      activityScores[actId].sessions += 1;
    }

    // 2. Evaluasi sisa record yang belum tercocokkan (hanya jika sesi tersebut aktif)
    studentRecords.forEach((rec) => {
      if (matchedRecordIds.has(rec.id)) return;
      const rDate = rec.operational_date?.substring(0, 10) || getWibDateStr(rec.submitted_at);

      // Hanya evaluasi jika kegiatan pada tanggal ini berstatus aktif
      if (!isActivitySessionActive(rec.activity_id, rDate, attendanceRecords, attendanceSessions)) {
        return;
      }

      const actId = rec.activity_id;
      if (!activityScores[actId]) {
        activityScores[actId] = {
          activityId: actId,
          activityName: rec.activity_name,
          activityCode: 'ACT',
          hadir: 0,
          izin: 0,
          alpa: 0,
          score: 0,
          sessions: 0,
          percentage: 100,
        };
      }

      const cat = classifyAttendanceRecord(rec);

      if (cat === 'hadir') {
        hadirCount += 1;
        activityScores[actId].hadir += 1;
      } else if (cat === 'izin') {
        izinCount += 1;
        activityScores[actId].izin += 1;
      } else {
        alpaCount += 1;
        activityScores[actId].alpa += 1;
      }
      activityScores[actId].sessions += 1;
    });

    // Hitung persentase per kegiatan santri
    Object.keys(activityScores).forEach((actId) => {
      const itm = activityScores[actId];
      const sScore = itm.hadir * 1.0 + itm.izin * 0.5 + itm.alpa * 0;
      itm.score = sScore;
      itm.percentage =
        itm.sessions > 0 ? Math.round((sScore / itm.sessions) * 100) : 100;
    });

    const totalSessions = hadirCount + izinCount + alpaCount;
    const totalScore = hadirCount * 1.0 + izinCount * 0.5 + alpaCount * 0;
    const scorePercentage =
      totalSessions > 0 ? Math.round((totalScore / totalSessions) * 1000) / 10 : 100;

    const isWarning = totalSessions > 0 && scorePercentage < 70;

    return {
      student: st,
      hadirCount,
      izinCount,
      alpaCount,
      totalSessions,
      totalScore,
      scorePercentage,
      isWarning,
      activityScores,
    };
  });

  // Urutkan studentScores dari persentase terendah ke tertinggi agar santri bermasalah terlihat cepat
  const sortedStudents = [...studentScores].sort(
    (a, b) => a.scorePercentage - b.scorePercentage
  );

  const warningStudents = sortedStudents.filter((s) => s.isWarning);

  // Hitung statistik global per kegiatan berdasarkan rekapitulasi seluruh santri
  const activityStats = activities.map((act) => {
    let hadir = 0;
    let izin = 0;
    let alpa = 0;
    let total = 0;

    studentScores.forEach((stScore) => {
      const actScore = stScore.activityScores[act.id];
      if (actScore) {
        hadir += actScore.hadir;
        izin += actScore.izin;
        alpa += actScore.alpa;
        total += actScore.sessions;
      }
    });

    const avgScore = total > 0 ? hadir * 1.0 + izin * 0.5 : 0;
    const rate = total > 0 ? Math.round((avgScore / total) * 1000) / 10 : 100;

    return {
      activityId: act.id,
      activityName: act.name,
      activityCode: act.code,
      hadirCount: hadir,
      izinCount: izin,
      alpaCount: alpa,
      totalSessions: total,
      averageScore: avgScore,
      rate,
    };
  });

  // Hitung rata-rata global
  const totalScoreAll = studentScores.reduce((acc, curr) => acc + curr.scorePercentage, 0);
  const averageScorePercentage =
    studentScores.length > 0
      ? Math.round((totalScoreAll / studentScores.length) * 10) / 10
      : 100;

  const tierSangatBaikCount = studentScores.filter((s) => s.scorePercentage >= 85).length;
  const tierCukupCount = studentScores.filter(
    (s) => s.scorePercentage >= 70 && s.scorePercentage < 85
  ).length;
  const tierPeringatanCount = warningStudents.length;

  return {
    monthKey: monthFilter,
    monthLabel,
    totalStudents: santriList.length,
    averageScorePercentage,
    warningCount: warningStudents.length,
    tierSangatBaikCount,
    tierCukupCount,
    tierPeringatanCount,
    activityStats,
    studentScores: sortedStudents,
    warningStudents,
  };
}
