'use client';

import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Lock,
  RefreshCw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import { getWibDateStr } from '@/lib/schedule';
import {
  PIKET_DAY_NAMES,
  PiketDayKey,
  UBUDIYAH_SCHEDULE,
  getIsoDayFromDateStr,
  getKebersihanForDayAndShift,
  getPiketWeekShift,
  matchesStudentNickname,
} from '@/lib/piket';
import PiketReminderCard from '@/components/piket/PiketReminderCard';

const DAYS_LIST: PiketDayKey[] = [1, 2, 3, 4, 5];

export default function SantriPiketPage() {
  const { currentUser, effectiveTime } = useStore();
  const todayStr = getWibDateStr(effectiveTime);
  const todayIsoDay = getIsoDayFromDateStr(todayStr);

  // Default pilih hari ini jika Senin–Jumat, selain itu default Senin
  const [selectedDay, setSelectedDay] = useState<PiketDayKey>(() =>
    todayIsoDay >= 1 && todayIsoDay <= 5 ? (todayIsoDay as PiketDayKey) : 1
  );
  // 0 = Minggu Ini, 1 = Minggu Depan, 2 = 2 Minggu Lagi
  const [weekOffset, setWeekOffset] = useState<number>(0);

  const activeShift = useMemo(
    () => getPiketWeekShift(todayStr, weekOffset),
    [todayStr, weekOffset]
  );

  const ubudiyahList = useMemo(() => UBUDIYAH_SCHEDULE[selectedDay], [selectedDay]);
  const kebersihanList = useMemo(
    () => getKebersihanForDayAndShift(selectedDay, activeShift),
    [selectedDay, activeShift]
  );

  const weekLabel =
    weekOffset === 0
      ? 'Minggu Ini'
      : weekOffset === 1
        ? 'Minggu Depan (+1)'
        : weekOffset === -1
          ? 'Minggu Lalu (-1)'
          : weekOffset > 1
            ? `${weekOffset} Minggu Lagi`
            : `${Math.abs(weekOffset)} Minggu Lalu`;

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#146B50] to-[#0B3D2E] text-[#D6A84F] flex items-center justify-center shadow-xs shrink-0">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight">
              Jadwal Piket Pondok
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Piket Ubudiyah (Tetap) &amp; Piket Kebersihan (Rolling 2 Orang Geser per Minggu)
            </p>
          </div>
        </div>

        {/* Filter Minggu untuk Rolling Kebersihan */}
        <div className="flex items-center gap-1.5 self-start sm:self-center bg-stone-100 dark:bg-stone-800/80 p-1.5 rounded-2xl border border-stone-200/70 dark:border-stone-700/70">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition cursor-pointer"
            title="Minggu sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="px-3 py-1 rounded-xl bg-white dark:bg-stone-700 text-xs font-extrabold text-[#0D7B5F] dark:text-[#E0B45C] shadow-xs cursor-pointer"
            title="Kembali ke minggu ini"
          >
            {weekLabel}
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            className="p-1.5 rounded-xl hover:bg-white dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition cursor-pointer"
            title="Minggu berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pengingat Tugas Piket Santri yang Sedang Login (jika ada hari ini) */}
      <PiketReminderCard variant="inline" />

      {/* Selector Hari Senin–Jumat */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {DAYS_LIST.map((dayKey) => {
          const isSelected = selectedDay === dayKey;
          const isToday = todayIsoDay === dayKey && weekOffset === 0;
          return (
            <button
              key={dayKey}
              type="button"
              onClick={() => setSelectedDay(dayKey)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold transition flex items-center gap-2 shrink-0 cursor-pointer border ${
                isSelected
                  ? 'bg-[#0D7B5F] text-white border-[#0D7B5F] shadow-sm'
                  : 'bg-white dark:bg-[#0E1713] text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:border-[#0D7B5F]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 opacity-80" />
              <span>{PIKET_DAY_NAMES[dayKey]}</span>
              {isToday && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  Hari Ini
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Grid 2 Kolom: Piket Ubudiyah & Piket Kebersihan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* KOLOM 1: PIKET UBUDIYAH */}
        <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200/80 dark:border-stone-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0D7B5F] dark:text-emerald-400 flex items-center justify-center">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                  Piket Ubudiyah — {PIKET_DAY_NAMES[selectedDay]}
                </h2>
                <p className="text-[11px] text-stone-500">
                  Jadwal tetap mingguan • Pengingat notif H-5 jam
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[10px] font-bold">
              Jadwal Tetap
            </span>
          </div>

          <div className="space-y-2">
            {ubudiyahList.map((item) => {
              const isMe = matchesStudentNickname(item.nickname, currentUser);
              return (
                <div
                  key={item.bagian}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                    isMe
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-[#0D7B5F] ring-1 ring-[#0D7B5F]/30'
                      : 'bg-stone-50/70 dark:bg-stone-900/40 border-stone-200/70 dark:border-stone-800'
                  }`}
                >
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                      {item.bagian}
                    </div>
                    <div className="text-[10px] text-stone-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>
                        Pukul {item.scheduleTime} WIB • Notif {item.reminderTime}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isMe && (
                      <span className="px-2 py-0.5 rounded-md bg-[#0D7B5F] text-white text-[10px] font-extrabold">
                        Anda
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      {item.nickname}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* KOLOM 2: PIKET KEBERSIHAN */}
        <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200/80 dark:border-stone-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-stone-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                  Piket Kebersihan — {PIKET_DAY_NAMES[selectedDay]}
                </h2>
                <p className="text-[11px] text-stone-500">
                  Siklus Rolling Mingguan ({weekLabel}) • Notif Subuh 04:00 WIB
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60 text-[10px] font-bold flex items-center gap-1">
              <RefreshCw className="w-3 h-3" />
              <span>Rolling 2 Org</span>
            </span>
          </div>

          <div className="space-y-2">
            {kebersihanList.map((item) => {
              const isMe = item.nicknames.some((n) => matchesStudentNickname(n, currentUser));
              return (
                <div
                  key={item.bagian}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                    isMe
                      ? 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-500 ring-1 ring-sky-500/30'
                      : 'bg-stone-50/70 dark:bg-stone-900/40 border-stone-200/70 dark:border-stone-800'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div>
                      <div className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                        <span>{item.bagian}</span>
                        {item.isFixed && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-extrabold">
                            <Lock className="w-2.5 h-2.5" />
                            Tetap
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-stone-500 mt-0.5">
                        {item.isFixed
                          ? 'Penanggung jawab tetap (tidak ikut rolling)'
                          : 'Bergeser otomatis setiap pekan'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {item.nicknames.length === 0 ? (
                      <span className="px-3 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-bold text-stone-400">
                        -
                      </span>
                    ) : (
                      item.nicknames.map((nick) => {
                        const isSelfNick = matchesStudentNickname(nick, currentUser);
                        return (
                          <span
                            key={nick}
                            className={`px-3 py-1 rounded-xl border text-xs font-extrabold ${
                              isSelfNick
                                ? 'bg-sky-600 text-white border-sky-600'
                                : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            {nick}
                            {isSelfNick ? ' (Anda)' : ''}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
