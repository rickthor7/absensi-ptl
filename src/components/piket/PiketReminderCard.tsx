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
  Camera,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import { ActivePiketTask, getStudentActivePiketTasks } from '@/lib/piket';
import PiketPhotoModal from '@/components/piket/PiketPhotoModal';

interface PiketReminderCardProps {
  variant?: 'popup' | 'inline';
}

export default function PiketReminderCard({ variant = 'popup' }: PiketReminderCardProps) {
  const {
    currentUser,
    effectiveTime,
    piketReports,
    submitPiketReport,
    resetPiketReport,
  } = useStore();
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [photoModalTask, setPhotoModalTask] = useState<ActivePiketTask | null>(null);
  const [busyTaskKey, setBusyTaskKey] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeTasks = useMemo(() => {
    if (!currentUser || currentUser.role !== 'santri') return [];
    return getStudentActivePiketTasks(currentUser, effectiveTime);
  }, [currentUser, effectiveTime]);

  const reportByKey = useMemo(() => {
    const map = new Map<string, (typeof piketReports)[number]>();
    piketReports.forEach((rep) => map.set(rep.taskKey, rep));
    return map;
  }, [piketReports]);

  if (!mounted || activeTasks.length === 0) return null;

  const isTaskDone = (taskKey: string) => {
    const rep = reportByKey.get(taskKey);
    return rep?.status === 'selesai';
  };

  const pendingTasks = activeTasks.filter((t) => !isTaskDone(t.taskKey));
  const allDone = pendingTasks.length === 0;

  const handleConfirmUbudiyah = async (task: ActivePiketTask) => {
    setBusyTaskKey(task.taskKey);
    try {
      await submitPiketReport({
        taskKey: task.taskKey,
        dateStr: task.dateStr,
        category: task.category,
        bagian: task.bagian,
      });
    } finally {
      setBusyTaskKey(null);
    }
  };

  const handleUndoUbudiyah = async (task: ActivePiketTask) => {
    setBusyTaskKey(task.taskKey);
    try {
      await resetPiketReport({
        taskKey: task.taskKey,
        dateStr: task.dateStr,
        category: task.category,
        bagian: task.bagian,
        reason: 'Dibatalkan oleh santri',
      });
    } finally {
      setBusyTaskKey(null);
    }
  };

  // ── MODE POPUP KECIL MELAYANG DI ATAS LAYAR ──
  if (variant === 'popup') {
    if (dismissed || allDone) {
      return photoModalTask ? (
        <PiketPhotoModal task={photoModalTask} onClose={() => setPhotoModalTask(null)} />
      ) : null;
    }

    return (
      <>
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
                    Kebersihan wajib kirim foto kamera belakang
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
                const existingRep = reportByKey.get(task.taskKey);
                const wasRejected = existingRep?.status === 'ditolak';
                const isBusy = busyTaskKey === task.taskKey;

                return (
                  <div
                    key={task.taskKey}
                    className="p-2.5 rounded-xl bg-white/10 border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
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

                      {isKebersihan ? (
                        <button
                          type="button"
                          onClick={() => setPhotoModalTask(task)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#E0B45C] hover:bg-amber-300 text-[#06241B] text-[11px] font-black transition flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Foto Bukti</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleConfirmUbudiyah(task)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#06241B] text-[11px] font-black transition flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Selesai</span>
                        </button>
                      )}
                    </div>

                    {wasRejected && existingRep?.reviewNote && (
                      <div className="text-[10px] text-rose-300 bg-rose-500/20 border border-rose-400/30 rounded-lg px-2 py-1 flex items-center gap-1.5">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">Musyrif: {existingRep.reviewNote}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {photoModalTask && (
          <PiketPhotoModal task={photoModalTask} onClose={() => setPhotoModalTask(null)} />
        )}
      </>
    );
  }

  // ── MODE INLINE (HALAMAN KHUSUS /santri/piket) ──
  return (
    <>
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
              {allDone ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <ClipboardCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {allDone ? 'Alhamdulillah, Piket Anda Selesai!' : 'Tugas Piket Anda Saat Ini'}
              </h3>
              <p className="text-[11px] text-stone-600 dark:text-stone-400">
                {allDone
                  ? 'Terima kasih telah menunaikan amanah piket pondok.'
                  : 'Piket kebersihan wajib melampirkan foto kamera belakang agar bisa dipantau Musyrif.'}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-3 space-y-2.5">
          {activeTasks.map((task) => {
            const rep = reportByKey.get(task.taskKey);
            const isConfirmed = rep?.status === 'selesai';
            const wasRejected = rep?.status === 'ditolak';
            const isKebersihan = task.category === 'kebersihan';
            const isBusy = busyTaskKey === task.taskKey;

            return (
              <div
                key={task.taskKey}
                className={`p-3 rounded-xl border space-y-2 transition-all ${
                  isConfirmed
                    ? 'bg-white/70 dark:bg-stone-900/50 border-emerald-200 dark:border-emerald-800/50'
                    : 'bg-white dark:bg-[#0E1713] border-amber-200/90 dark:border-amber-800/60 shadow-xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                        {rep?.photoUrl && (
                          <img
                            src={rep.photoUrl}
                            alt="Bukti piket"
                            className="w-9 h-9 rounded-lg object-cover border border-emerald-300"
                          />
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </span>
                        {!isKebersihan && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUndoUbudiyah(task)}
                            title="Batalkan konfirmasi"
                            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : isKebersihan ? (
                      <button
                        type="button"
                        onClick={() => setPhotoModalTask(task)}
                        className="px-3.5 py-2 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-200" />
                        <span>Kirim Foto Bukti</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleConfirmUbudiyah(task)}
                        className="px-3.5 py-2 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
                        )}
                        <span>Konfirmasi Selesai</span>
                      </button>
                    )}
                  </div>
                </div>

                {wasRejected && rep?.reviewNote && (
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-[11px] text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      <strong>Diminta ulang Musyrif:</strong> {rep.reviewNote}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {photoModalTask && (
        <PiketPhotoModal task={photoModalTask} onClose={() => setPhotoModalTask(null)} />
      )}
    </>
  );
}
