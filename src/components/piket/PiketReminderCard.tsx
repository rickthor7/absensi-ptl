'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardCheck,
  Sparkles,
  Volume2,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import {
  getConfirmedPiketKeys,
  getStudentActivePiketTasks,
  setPiketTaskConfirmed,
} from '@/lib/piket';

export default function PiketReminderCard() {
  const { currentUser, effectiveTime } = useStore();
  const [confirmedMap, setConfirmedMap] = useState<Record<string, string>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setConfirmedMap(getConfirmedPiketKeys());
  }, []);

  const activeTasks = useMemo(() => {
    if (!currentUser || currentUser.role !== 'santri') return [];
    return getStudentActivePiketTasks(currentUser, effectiveTime);
  }, [currentUser, effectiveTime]);

  if (!mounted || activeTasks.length === 0) return null;

  const pendingCount = activeTasks.filter((t) => !confirmedMap[t.taskKey]).length;
  const allDone = pendingCount === 0;

  const handleToggleConfirm = (taskKey: string, confirm: boolean) => {
    const updated = setPiketTaskConfirmed(taskKey, confirm);
    setConfirmedMap({ ...updated });
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-all shadow-xs ${
        allDone
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
          : 'bg-gradient-to-br from-amber-50 via-orange-50/70 to-amber-50 dark:from-amber-950/40 dark:via-stone-900 dark:to-amber-950/30 border-amber-300 dark:border-amber-700/70'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/5 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              allDone
                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-[#0D7B5F] dark:text-emerald-300'
                : 'bg-amber-500 text-white shadow-xs'
            }`}
          >
            {allDone ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <ClipboardCheck className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {allDone ? 'Alhamdulillah, Piket Selesai!' : 'Pengingat Jadwal Piket Anda'}
              </h3>
              {!allDone && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold uppercase">
                  {pendingCount} Belum Dikonfirmasi
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              {allDone
                ? 'Terima kasih telah menunaikan amanah piket pondok hari ini.'
                : 'Pengingat ini akan terus tampil sampai Anda menekan tombol konfirmasi selesai piket.'}
            </p>
          </div>
        </div>

        <Link
          href="/santri/piket"
          className="text-xs font-bold text-[#0D7B5F] dark:text-[#E0B45C] hover:underline flex items-center gap-1"
        >
          <span>Jadwal Lengkap</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Daftar Tugas Piket Aktif */}
      <div className="pt-3 space-y-2.5">
        {activeTasks.map((task) => {
          const isConfirmed = Boolean(confirmedMap[task.taskKey]);
          const isKebersihan = task.category === 'kebersihan';

          return (
            <div
              key={task.taskKey}
              className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                isConfirmed
                  ? 'bg-white/70 dark:bg-stone-900/50 border-emerald-200 dark:border-emerald-800/50'
                  : 'bg-white dark:bg-[#0E1713] border-amber-200/90 dark:border-amber-800/60 shadow-xs'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isKebersihan
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0D7B5F] dark:text-emerald-400'
                  }`}
                >
                  {isKebersihan ? (
                    <Sparkles className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-xs sm:text-sm font-extrabold ${
                        isConfirmed
                          ? 'text-stone-500 dark:text-stone-400 line-through'
                          : 'text-stone-900 dark:text-stone-100'
                      }`}
                    >
                      {task.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        isKebersihan
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      }`}
                    >
                      {isKebersihan ? 'Kebersihan' : 'Ubudiyah'}
                    </span>
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {task.timeInfo}
                    {task.partners && task.partners.length > 0 && (
                      <span className="ml-1.5 font-semibold text-stone-700 dark:text-stone-300">
                        • Rekan: {task.partners.join(', ')}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 self-end sm:self-center">
                {isConfirmed ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Selesai</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleConfirm(task.taskKey, false)}
                      title="Batalkan konfirmasi"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleConfirm(task.taskKey, true)}
                    className="px-3.5 py-2 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
                    <span>Konfirmasi Selesai Piket</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
