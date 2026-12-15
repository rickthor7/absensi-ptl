import { Profile } from '@/types';
import { getWibDateStr, getWibTimeParts, timeStringToMinutes } from '@/lib/schedule';

/**
 * Patokan Senin Minggu ke-0 (siklus rolling kebersihan 3 mingguan).
 * Pada minggu ini, posisi kebersihan sesuai tabel dasar:
 * - Pasangan 0: KM Atas Utara & KM Atas Selatan
 * - Pasangan 1: Depan Kamar & Lantai Atas
 * - Pasangan 2: Sampah (2 orang)
 * Minggu berikutnya (+1): Pasangan 0 -> Depan Kamar & Lantai Atas, Pasangan 1 -> Sampah, Pasangan 2 -> KM Atas.
 * Minggu berikutnya lagi (+2): Pasangan 0 -> Sampah, Pasangan 1 -> KM Atas, Pasangan 2 -> Depan Kamar & Lantai Atas.
 * KM Bawah selalu TETAP (tidak ikut rolling).
 */
export const PIKET_ANCHOR_MONDAY = '2026-12-07';

export type PiketDayKey = 1 | 2 | 3 | 4 | 5; // 1=Senin .. 5=Jumat

export const PIKET_DAY_NAMES: Record<PiketDayKey, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
};

export interface UbudiyahAssignment {
  day: PiketDayKey;
  bagian: string;
  slot: 'subuh' | 'maghrib' | 'isya';
  scheduleTime: string; // HH:mm WIB
  reminderTime: string; // HH:mm WIB (~5 jam sebelumnya)
  nickname: string;
}

export interface KebersihanAssignment {
  day: PiketDayKey;
  bagian: string;
  nicknames: string[];
  isFixed: boolean; // true khusus KM Bawah
}

export interface ActivePiketTask {
  taskKey: string; // Unik per tanggal + kategori + bagian (untuk konfirmasi)
  dateStr: string; // YYYY-MM-DD tanggal pelaksanaan piket
  category: 'kebersihan' | 'ubudiyah';
  bagian: string;
  label: string;
  timeInfo: string;
  isTomorrowReminder?: boolean;
  partners?: string[]; // Rekan piket jika ada (misal Sampah)
}

/**
 * Daftar Piket Ubudiyah (Jadwal Tetap Senin–Jumat)
 */
export const UBUDIYAH_SCHEDULE: Record<PiketDayKey, Omit<UbudiyahAssignment, 'day'>[]> = {
  1: [
    { bagian: 'Adzan Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'HISYAM' },
    { bagian: 'Imam Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: "DLIYA'" },
    { bagian: 'Adzan Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'NAJIB' },
    { bagian: 'Imam Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'PUTRA' },
    { bagian: 'Adzan Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'RIVAL' },
    { bagian: 'Imam Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'YAZID' },
  ],
  2: [
    { bagian: 'Adzan Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'DAFIQ' },
    { bagian: 'Imam Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'DIMAS' },
    { bagian: 'Adzan Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'JIHAD' },
    { bagian: 'Imam Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'ZUHDI' },
    { bagian: 'Adzan Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'LINGGAR' },
    { bagian: 'Imam Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'ALFIAN' },
  ],
  3: [
    { bagian: 'Adzan Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'AFIF' },
    { bagian: 'Imam Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'THORIQ' },
    { bagian: 'Adzan Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'ABYAN' },
    { bagian: 'Imam Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'FAWWAZ' },
    { bagian: 'Adzan Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'ALAM' },
    { bagian: 'Imam Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'RIFQI' },
  ],
  4: [
    { bagian: 'Adzan Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'HIDAYAT' },
    { bagian: 'Imam Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'ADZIN' },
    { bagian: 'Adzan Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'WAHYU' },
    { bagian: 'Imam Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'ZAKI' },
    { bagian: 'Adzan Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'NIZAR' },
    { bagian: 'Imam Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'DIKA' },
  ],
  5: [
    { bagian: 'Adzan Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'ARJUNA' },
    { bagian: 'Imam Subuh', slot: 'subuh', scheduleTime: '04:15', reminderTime: '22:00 (H-1)', nickname: 'FAKIH' },
    { bagian: 'Adzan Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'RIZKY' },
    { bagian: 'Imam Maghrib', slot: 'maghrib', scheduleTime: '17:45', reminderTime: '12:45', nickname: 'YUSUF' },
    { bagian: 'Adzan Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'NAILUL' },
    { bagian: 'Imam Isya', slot: 'isya', scheduleTime: '19:00', reminderTime: '14:00', nickname: 'BAHRUS' },
  ],
};

/**
 * Data Dasar Piket Kebersihan (Minggu ke-0)
 * - fixedKmBawah: Tetap tidak pernah rolling
 * - rollingPairs: [Pasangan 0 (KM Atas Utara/Selatan), Pasangan 1 (Depan Kamar/Lantai Atas), Pasangan 2 (Sampah)]
 */
interface KebersihanBaseDay {
  fixedKmBawah: string;
  rollingPairs: [[string, string], [string, string], [string, string]];
}

export const KEBERSIHAN_BASE_SCHEDULE: Record<PiketDayKey, KebersihanBaseDay> = {
  1: {
    fixedKmBawah: 'RIFQI',
    rollingPairs: [
      ['ALFIAN', 'THORIQ'],
      ['AFIF', 'ZUHDI'],
      ['FAKIH', 'ZAKI'],
    ],
  },
  2: {
    fixedKmBawah: 'ADZIN',
    rollingPairs: [
      ["DLIYA'", 'WAHYU'],
      ['YAZID', 'FAWWAZ'],
      ['YUSUF', 'HISYAM'],
    ],
  },
  3: {
    fixedKmBawah: 'SAKHOWI',
    rollingPairs: [
      ['PUTRA', 'DIKA'],
      ['HIDAYAT', 'LINGGAR'],
      ['BAHRUS', '-'],
    ],
  },
  4: {
    fixedKmBawah: 'JIHAD',
    rollingPairs: [
      ['NAILUL', 'BAHRUS'],
      ['YUSUF', 'AKBAR'],
      ['ALAM', 'RIZKY'],
    ],
  },
  5: {
    fixedKmBawah: 'ARJUNA',
    rollingPairs: [
      ['NAJIB', 'NIZAR'],
      ['DIMAS', 'DAFIQ'],
      ['RIVAL', 'ABYAN'],
    ],
  },
};

export function normalizeNickname(name?: string | null): string {
  if (!name) return '';
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export function matchesStudentNickname(targetNickname: string, profile?: Partial<Profile> | null): boolean {
  if (!targetNickname || targetNickname === '-' || !profile) return false;
  const cleanTarget = normalizeNickname(targetNickname);
  if (!cleanTarget) return false;

  if (profile.nickname && normalizeNickname(profile.nickname) === cleanTarget) {
    return true;
  }
  const firstWord = profile.full_name?.trim().split(/\s+/)[0];
  if (firstWord && normalizeNickname(firstWord) === cleanTarget) {
    return true;
  }
  return false;
}

/**
 * Mengembalikan ISO day of week (1=Senin .. 7=Ahad) dari string tanggal YYYY-MM-DD
 */
export function getIsoDayFromDateStr(dateStr: string): number {
  const d = new Date(`${dateStr.substring(0, 10)}T12:00:00+07:00`);
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

/**
 * Menambahkan N hari ke tanggal YYYY-MM-DD dan mengembalikan YYYY-MM-DD
 */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr.substring(0, 10)}T12:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return getWibDateStr(d);
}

/**
 * Menghitung shift rolling minggu (0, 1, atau 2) relatif terhadap PIKET_ANCHOR_MONDAY.
 * Setiap ganti minggu (Senin baru), shift bertambah +1 (siklus 3 minggu).
 */
export function getPiketWeekShift(dateStr: string, weekOffsetOverride = 0): number {
  const anchorMs = new Date(`${PIKET_ANCHOR_MONDAY}T00:00:00+07:00`).getTime();
  const targetMs = new Date(`${dateStr.substring(0, 10)}T00:00:00+07:00`).getTime();
  const diffDays = Math.floor((targetMs - anchorMs) / (24 * 60 * 60 * 1000));
  const weekDiff = Math.floor(diffDays / 7) + weekOffsetOverride;
  return ((weekDiff % 3) + 3) % 3;
}

/**
 * Mengambil jadwal Piket Ubudiyah untuk tanggal tertentu (kosong di Sabtu/Ahad)
 */
export function getUbudiyahForDate(dateStr: string): UbudiyahAssignment[] {
  const isoDay = getIsoDayFromDateStr(dateStr);
  if (isoDay < 1 || isoDay > 5) return [];
  const dayKey = isoDay as PiketDayKey;
  return UBUDIYAH_SCHEDULE[dayKey].map((item) => ({
    day: dayKey,
    ...item,
  }));
}

/**
 * Mengambil jadwal Piket Kebersihan untuk hari & shift minggu tertentu (rolling 2 orang geser per minggu)
 */
export function getKebersihanForDayAndShift(dayKey: PiketDayKey, shift: number): KebersihanAssignment[] {
  const base = KEBERSIHAN_BASE_SCHEDULE[dayKey];
  const normalizedShift = ((shift % 3) + 3) % 3;

  // Slot 0 = KM Atas (Utara & Selatan), Slot 1 = Depan Kamar & Lantai Atas, Slot 2 = Sampah
  const kmAtasPair = base.rollingPairs[(0 - normalizedShift + 3) % 3];
  const kamarLantaiPair = base.rollingPairs[(1 - normalizedShift + 3) % 3];
  const sampahPair = base.rollingPairs[(2 - normalizedShift + 3) % 3];

  const cleanList = (arr: string[]) => arr.filter((n) => n && n.trim() && n.trim() !== '-');

  return [
    {
      day: dayKey,
      bagian: 'KM Atas Utara',
      nicknames: cleanList([kmAtasPair[0]]),
      isFixed: false,
    },
    {
      day: dayKey,
      bagian: 'KM Atas Selatan',
      nicknames: cleanList([kmAtasPair[1]]),
      isFixed: false,
    },
    {
      day: dayKey,
      bagian: 'KM Bawah',
      nicknames: [base.fixedKmBawah],
      isFixed: true,
    },
    {
      day: dayKey,
      bagian: 'Depan Kamar',
      nicknames: cleanList([kamarLantaiPair[0]]),
      isFixed: false,
    },
    {
      day: dayKey,
      bagian: 'Lantai Atas',
      nicknames: cleanList([kamarLantaiPair[1]]),
      isFixed: false,
    },
    {
      day: dayKey,
      bagian: 'Sampah',
      nicknames: cleanList([sampahPair[0], sampahPair[1]]),
      isFixed: false,
    },
  ];
}

/**
 * Mengambil jadwal Piket Kebersihan untuk tanggal tertentu (kosong di Sabtu/Ahad)
 */
export function getKebersihanForDate(dateStr: string): KebersihanAssignment[] {
  const isoDay = getIsoDayFromDateStr(dateStr);
  if (isoDay < 1 || isoDay > 5) return [];
  const shift = getPiketWeekShift(dateStr);
  return getKebersihanForDayAndShift(isoDay as PiketDayKey, shift);
}

/**
 * Mengambil daftar tugas piket aktif untuk santri yang sedang login:
 * - Piket Kebersihan hari ini (muncul mulai Subuh 04:00 WIB sampai selesai dikonfirmasi)
 * - Piket Ubudiyah hari ini (muncul H-5 jam sebelum jadwalnya: Maghrib mulai 12:45, Isya mulai 14:00, Subuh sejak malam H-1)
 * - Piket Ubudiyah Subuh BESOK (muncul mulai jam 22:00 WIB malam sebelumnya)
 */
export function getStudentActivePiketTasks(profile: Profile, now: Date): ActivePiketTask[] {
  const todayStr = getWibDateStr(now);
  const wibTime = getWibTimeParts(now);
  const nowMinutes = wibTime.hours * 60 + wibTime.minutes;
  const tasks: ActivePiketTask[] = [];

  // 1. Piket Kebersihan Hari Ini (muncul mulai jam 04:00 WIB)
  if (nowMinutes >= 4 * 60) {
    const kebersihanToday = getKebersihanForDate(todayStr);
    for (const item of kebersihanToday) {
      if (item.nicknames.some((n) => matchesStudentNickname(n, profile))) {
        const partners = item.nicknames.filter((n) => !matchesStudentNickname(n, profile));
        tasks.push({
          taskKey: `kebersihan-${todayStr}-${item.bagian}`,
          dateStr: todayStr,
          category: 'kebersihan',
          bagian: item.bagian,
          label: `Piket Kebersihan: ${item.bagian}`,
          timeInfo: item.isFixed
            ? 'Tugas Tetap • Mulai Subuh (04:00 WIB)'
            : 'Jadwal Rolling Mingguan • Mulai Subuh (04:00 WIB)',
          partners,
        });
      }
    }
  }

  // 2. Piket Ubudiyah Hari Ini (H-5 jam sebelum jadwalnya, bukan sejak pagi)
  // - Subuh (04:15): sudah aktif sejak 22:00 malam H-1 -> tetap aktif dari 00:00 hari H
  // - Maghrib (17:45): aktif mulai 12:45 WIB (H-5 jam)
  // - Isya (19:00): aktif mulai 14:00 WIB (H-5 jam)
  const ubudiyahToday = getUbudiyahForDate(todayStr);
  for (const item of ubudiyahToday) {
    if (!matchesStudentNickname(item.nickname, profile)) continue;
    const scheduleMinutes = timeStringToMinutes(item.scheduleTime);
    const startMinutes = item.slot === 'subuh' ? 0 : Math.max(0, scheduleMinutes - 300);
    if (nowMinutes < startMinutes) continue;

    tasks.push({
      taskKey: `ubudiyah-${todayStr}-${item.bagian}`,
      dateStr: todayStr,
      category: 'ubudiyah',
      bagian: item.bagian,
      label: `Piket Ubudiyah: ${item.bagian}`,
      timeInfo: `Jadwal Hari Ini • Pukul ${item.scheduleTime} WIB`,
    });
  }

  // 3. Pengingat Malam (mulai 22:00 WIB) untuk Piket Ubudiyah Subuh BESOK
  if (wibTime.hours >= 22) {
    const tomorrowStr = addDaysToDateStr(todayStr, 1);
    const ubudiyahTomorrow = getUbudiyahForDate(tomorrowStr);
    for (const item of ubudiyahTomorrow) {
      if (item.slot === 'subuh' && matchesStudentNickname(item.nickname, profile)) {
        tasks.push({
          taskKey: `ubudiyah-${tomorrowStr}-${item.bagian}`,
          dateStr: tomorrowStr,
          category: 'ubudiyah',
          bagian: item.bagian,
          label: `Persiapan Besok Subuh: ${item.bagian}`,
          timeInfo: `Jadwal Besok Subuh • Pukul ${item.scheduleTime} WIB`,
          isTomorrowReminder: true,
        });
      }
    }
  }

  return tasks;
}

const PIKET_CONFIRM_STORAGE_KEY = 'absensi_ptl_piket_confirmations_v1';

export function getConfirmedPiketKeys(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PIKET_CONFIRM_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setPiketTaskConfirmed(taskKey: string, confirmed: boolean): Record<string, string> {
  const current = getConfirmedPiketKeys();
  if (confirmed) {
    current[taskKey] = new Date().toISOString();
  } else {
    delete current[taskKey];
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PIKET_CONFIRM_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // ignore
    }
  }
  return current;
}
