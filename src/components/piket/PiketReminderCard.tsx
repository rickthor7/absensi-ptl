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
  X,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import {
  getConfirmedPiketKeys,
  getStudentActivePiketTasks,
  setPiketTaskConfirmed,
} from '@/lib/piket';

interface PiketReminderCardProps {
  variant?: 'popup' | 'inline';
}

export default function PiketReminderCard({ variant = 'popup' }: PiketReminderCardProps) {
  const { currentUser, effectiveTime } = useStore();
  const [confirmedMap, setConfirmedMap] = useState<Record<string, string>>({});
  const [dismissed, setDismissed] = useState(false);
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

  const pendingTasks = activeTasks.filter((t) => !confirmedMap[t.taskKey]);
  const allDone = pendingTasks.length === 0;

  const handleToggleConfirm = (taskKey: string, confirm: boolean) => {
    const updated = setPiketTaskConfirmed(taskKey, confirm);
    setConfirmedMap({ ...updated });
  };

  // ── MODE POPUP KECIL MELAYANG DI ATAS LAYAR ──
  // Hanya muncul jika ada piket yang belum dikonfirmasi & belum di-close pada sesi buka web ini.
  // Jika di-close tanpa konfirmasi, saat web dibuka/refresh lagi akan otomatis muncul kembali.
  if (variant === 'popup') {
    if (dismissed || allDone) return null;

    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md animate-in fade-in slide-in-from-top-3 duration-300"
      >
        <div className="rounded-2xl bg-[#06241B]/95 dark:bg-[#0B1D16]/95 backdrop-blur-md text-white border border-amber-400/50 shadow-2xl shadow-black/30 p-3.5 space-y-2.5">
          {/* Header kompak + tombol Close */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-400/20 border border-amber-400/40 text-[#E0B45C] flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white truncate">
                  Pengingat Piket Anda ({pendingTasks.length})
                </p>
                <p className="text-[10px] text-amber-200/80 truncate">
                  Konfirmasi jika sudah selesai piket
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                href="/santri/piket"
                onClick={() => setDismissed(true)}
                className="px-2 py-1 rounded-lg text-[10px] font-bold text-[#E0B45C] hover:bg-white/10 transition flex items-center gap-0.5"
              >
                <span>Jadwal</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Tutup sementara"
                title="Tutup sementara (muncul lagi saat buka web jika belum selesai)"
                className="p-1 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Daftar tugas yang belum selesai */}
          <div className="space-y-1.5">
            {pendingTasks.map((task) => {
              const isKebersihan = task.category === 'kebersihan';
              return (
                <div
                  key={task.taskKey}
                  className="p-2.5 rounded-xl bg-white/10 border border-white/10 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                        isKebersihan
                          ? 'bg-sky-400/20 text-sky-300'
                          : 'bg-emerald-400/20 text-emerald-300'
                      }`}
                    >
                      {isKebersihan ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">{task.bagian}</p>
                      <p className="text-[10px] text-stone-300 truncate">
                        {isKebersihan ? 'Kebersihan' : 'Ubudiyah'}
                        {task.isTomorrowReminder ? ' • Besok Subuh' : ''}
                        {task.partners && task.partners.length > 0
                          ? ` • dgn ${task.partners.join(', ')}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleConfirm(task.taskKey, true)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#06241B] text-[11px] font-black transition flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Selesai</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ── MODE INLINE (HANYA DIPAKAI DI HALAMAN KHUSUS /santri/piket) ──
  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-all shadow-xs ${
        allDone
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
          : 'bg-gradient-to-br from-amber-50 via-orange-50/70 to-amber-50 dark:from-amber-950/40 dark:via-stone-900 dark:to-amber-950/30 border-amber-300 dark:border-amber-700/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/5 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              allDone
                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-[#0D7B5F] dark:text-emerald-300'
                : 'bg-amber-500 text-white shadow-xs'
            }`}
          >
            {allDone ? <CheckCircle2 className="w-5 h-5" /> : <ClipboardCheck className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              {allDone ? 'Alhamdulillah, Piket Anda Selesai!' : 'Tugas Piket Anda Saat Ini'}
            </h3>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              {allDone
                ? 'Terima kasih telah menunaikan amanah piket pondok.'
                : 'Tekan tombol konfirmasi setelah selesai menjalankan piket.'}
            </p>
          </div>
        </div>
      </div>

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
                  {isKebersihan ? <Sparkles className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <span
                    className={`text-xs sm:text-sm font-extrabold ${
                      isConfirmed
                        ? 'text-stone-500 dark:text-stone-400 line-through'
                        : 'text-stone-900 dark:text-stone-100'
                    }`}
                  >
                    {task.label}
                  </span>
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
