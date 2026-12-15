'use client';

import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  AlertCircle,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  BellRing,
  Loader2,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import { triggerPushNotification } from '@/lib/push';
import { formatIndonesianDate, formatTime24, getWibDateStr } from '@/lib/schedule';
import {
  addDaysToDateStr,
  getIsoDayFromDateStr,
  getKebersihanForDate,
  getPiketWeekShift,
  getUbudiyahForDate,
  matchesStudentNickname,
} from '@/lib/piket';
import { PiketReport } from '@/types';

export default function MusyrifPiketMonitoringPage() {
  const {
    profiles,
    effectiveTime,
    piketReports,
    submitPiketReport,
    resetPiketReport,
  } = useStore();

  const todayStr = getWibDateStr(effectiveTime);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    title: string;
    subtitle: string;
    note?: string;
  } | null>(null);
  const [rejectModalTarget, setRejectModalTarget] = useState<{
    taskKey: string;
    dateStr: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isoDay = useMemo(() => getIsoDayFromDateStr(selectedDate), [selectedDate]);
  const isWeekend = isoDay === 6 || isoDay === 7;
  const weekShift = useMemo(() => getPiketWeekShift(selectedDate), [selectedDate]);

  const kebersihanList = useMemo(() => getKebersihanForDate(selectedDate), [selectedDate]);
  const ubudiyahList = useMemo(() => getUbudiyahForDate(selectedDate), [selectedDate]);

  const reportByKey = useMemo(() => {
    const map = new Map<string, PiketReport>();
    piketReports.forEach((rep) => map.set(rep.taskKey, rep));
    return map;
  }, [piketReports]);

  const santriProfiles = useMemo(
    () => profiles.filter((p) => p.role === 'santri'),
    [profiles]
  );

  // Statistik harian
  const stats = useMemo(() => {
    const totalKebersihan = kebersihanList.length;
    let doneKebersihan = 0;
    let withPhotoCount = 0;

    kebersihanList.forEach((item) => {
      const key = `kebersihan-${selectedDate}-${item.bagian}`;
      const rep = reportByKey.get(key);
      if (rep?.status === 'selesai') {
        doneKebersihan++;
        if (rep.photoUrl) withPhotoCount++;
      }
    });

    const totalUbudiyah = ubudiyahList.length;
    let doneUbudiyah = 0;
    ubudiyahList.forEach((item) => {
      const key = `ubudiyah-${selectedDate}-${item.bagian}`;
      const rep = reportByKey.get(key);
      if (rep?.status === 'selesai') doneUbudiyah++;
    });

    return {
      totalKebersihan,
      doneKebersihan,
      pendingKebersihan: totalKebersihan - doneKebersihan,
      withPhotoCount,
      totalUbudiyah,
      doneUbudiyah,
    };
  }, [kebersihanList, ubudiyahList, selectedDate, reportByKey]);

  const handleManualDone = async (params: {
    taskKey: string;
    category: 'kebersihan' | 'ubudiyah';
    bagian: string;
    nicknames: string[];
  }) => {
    setBusyKey(params.taskKey);
    try {
      const firstNick = params.nicknames[0] || '';
      const matched = santriProfiles.find((p) => matchesStudentNickname(firstNick, p));
      await submitPiketReport({
        taskKey: params.taskKey,
        dateStr: selectedDate,
        category: params.category,
        bagian: params.bagian,
        note: 'Dicek & ditandai selesai langsung oleh Musyrif',
        studentOverride: {
          id: matched?.id || `manual-${firstNick}`,
          name: matched?.full_name || firstNick || 'Petugas Piket',
          nickname: matched?.nickname || firstNick,
        },
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModalTarget) return;
    setBusyKey(rejectModalTarget.taskKey);
    try {
      await resetPiketReport({
        ...rejectModalTarget,
        reason:
          rejectReason.trim() || 'Area belum bersih / foto kurang jelas. Mohon foto ulang.',
      });
      setRejectModalTarget(null);
      setRejectReason('');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemindPendingKebersihan = async () => {
    setIsSendingReminder(true);
    setReminderFeedback(null);
    try {
      const pendingItems = kebersihanList.filter((item) => {
        const key = `kebersihan-${selectedDate}-${item.bagian}`;
        return reportByKey.get(key)?.status !== 'selesai';
      });

      if (pendingItems.length === 0) {
        setReminderFeedback({
          type: 'success',
          text: 'Semua bagian piket kebersihan sudah selesai.',
        });
        return;
      }

      let totalSent = 0;
      let totalTargetSantri = 0;

      for (const item of pendingItems) {
        for (const nick of item.nicknames) {
          const matched = santriProfiles.find((p) => matchesStudentNickname(nick, p));
          if (!matched?.id) continue;
          totalTargetSantri++;
          const res = await triggerPushNotification({
            title: `Pengingat Piket Kebersihan: ${item.bagian}`,
            message: `Assalamu'alaikum ${nick}, Musyrif mengingatkan piket kebersihan ${item.bagian} hari ini belum ada bukti foto selesai. Mohon segera dikerjakan ya!`,
            url: '/santri',
            tag: `piket-manual-remind-${selectedDate}-${item.bagian}-${Date.now()}`,
            targetUserId: matched.id,
          });
          if (res.success && (res.sent || 0) > 0) {
            totalSent += res.sent || 0;
          }
        }
      }

      if (totalSent > 0) {
        setReminderFeedback({
          type: 'success',
          text: `Notifikasi pengingat terkirim ke ${totalSent} perangkat santri yang belum piket.`,
        });
      } else {
        setReminderFeedback({
          type: 'error',
          text: `Terdapat ${totalTargetSantri} santri belum piket, namun belum ada yang mengaktifkan notifikasi HP.`,
        });
      }
    } finally {
      setIsSendingReminder(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 pb-14">
      {/* ── HEADER ── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#06241B] via-[#0B3D2E] to-[#146B50] p-5 sm:p-7 text-white shadow-md border border-[#D4A24C]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A24C] text-[#06241B] text-[11px] font-extrabold">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Monitoring Piket Pondok</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            Pantau Piket Kebersihan &amp; Ubudiyah
          </h1>
          <p className="text-xs text-emerald-100/90 max-w-2xl leading-relaxed">
            Pantau laporan bukti foto kamera belakang untuk seluruh bagian Piket Kebersihan (rolling 2 orang geser mingguan) serta konfirmasi petugas Piket Ubudiyah.
          </p>
        </div>

        {/* Date Picker & Quick Navigation */}
        <div className="flex flex-wrap items-center gap-2 bg-black/25 p-2 rounded-2xl border border-white/15 self-start lg:self-center">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysToDateStr(d, -1))}
            className="p-2 rounded-xl hover:bg-white/15 text-white transition cursor-pointer"
            title="Hari sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 px-2">
            <Calendar className="w-4 h-4 text-[#E0B45C]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer [color-scheme:dark]"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysToDateStr(d, 1))}
            className="p-2 rounded-xl hover:bg-white/15 text-white transition cursor-pointer"
            title="Hari berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {selectedDate !== todayStr && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="px-2.5 py-1.5 rounded-xl bg-[#E0B45C] text-[#06241B] text-[11px] font-extrabold cursor-pointer"
            >
              Hari Ini
            </button>
          )}
        </div>
      </div>

      {/* Info Tanggal & Ringkasan 4 Kartu */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs sm:text-sm font-extrabold text-stone-800 dark:text-stone-100">
            Jadwal Hari: <span className="text-[#0D7B5F] dark:text-[#E0B45C]">{formatIndonesianDate(selectedDate)}</span>
          </p>
          {!isWeekend && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[11px] font-bold">
              <RefreshCw className="w-3 h-3" />
              <span>Siklus Rolling Kebersihan: Pekan ke-{weekShift + 1} dari 3</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              Kebersihan Selesai
            </span>
            <div className="text-2xl font-black text-emerald-900 dark:text-emerald-200 mt-0.5">
              {stats.doneKebersihan} / {stats.totalKebersihan}
            </div>
            <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
              {stats.withPhotoCount} melampirkan bukti foto
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60">
            <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400">
              Belum Kirim Bukti
            </span>
            <div className="text-2xl font-black text-rose-900 dark:text-rose-200 mt-0.5">
              {stats.pendingKebersihan}
            </div>
            <span className="text-[10px] text-rose-700/80 dark:text-rose-400/80">
              Bagian kebersihan belum selesai
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
              Ubudiyah Terkonfirmasi
            </span>
            <div className="text-2xl font-black text-amber-900 dark:text-amber-200 mt-0.5">
              {stats.doneUbudiyah} / {stats.totalUbudiyah}
            </div>
            <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80">
              Adzan &amp; Imam (Subuh, Maghrib, Isya)
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
            <span className="text-[11px] font-bold text-stone-600 dark:text-stone-400">
              Status Hari Ini
            </span>
            <div className="text-lg font-black text-stone-900 dark:text-stone-100 mt-1">
              {isWeekend ? 'Libur Piket' : 'Hari Piket Aktif'}
            </div>
            <span className="text-[10px] text-stone-500">
              Jadwal rutin Senin s/d Jumat
            </span>
          </div>
        </div>
      </div>

      {isWeekend ? (
        <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center space-y-2">
          <Calendar className="w-10 h-10 text-stone-400 mx-auto" />
          <h3 className="text-base font-extrabold text-stone-800 dark:text-stone-100">
            Tidak Ada Jadwal Piket pada Hari {isoDay === 6 ? 'Sabtu' : 'Ahad'}
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Jadwal Piket Kebersihan dan Piket Ubudiyah pondok berlaku hari Senin sampai Jumat. Pilih tanggal Senin–Jumat di atas untuk memantau bukti foto piket.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ── BAGIAN 1: MONITORING PIKET KEBERSIHAN + BUKTI FOTO ── */}
          <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-stone-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                    Monitoring Piket Kebersihan &amp; Bukti Foto
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    Pengingat otomatis terkirim pukul 04:00, 09:00, 13:00, &amp; 16:30 WIB bagi yang belum selesai.
                  </p>
                </div>
              </div>

              {selectedDate === todayStr && stats.pendingKebersihan > 0 && (
                <button
                  type="button"
                  disabled={isSendingReminder}
                  onClick={() => void handleRemindPendingKebersihan()}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60"
                >
                  {isSendingReminder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <BellRing className="w-3.5 h-3.5" />
                  )}
                  <span>Ingatkan Belum Piket ({stats.pendingKebersihan})</span>
                </button>
              )}
            </div>

            {reminderFeedback && (
              <div
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                  reminderFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                }`}
              >
                {reminderFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {kebersihanList.map((item) => {
                const taskKey = `kebersihan-${selectedDate}-${item.bagian}`;
                const rep = reportByKey.get(taskKey);
                const isDone = rep?.status === 'selesai';
                const isRejected = rep?.status === 'ditolak';
                const isBusy = busyKey === taskKey;

                return (
                  <div
                    key={taskKey}
                    className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                      isDone
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                        : isRejected
                          ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
                          : 'bg-stone-50/60 dark:bg-stone-900/50 border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="p-4 space-y-3">
                      {/* Judul Bagian + Badge Status */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-extrabold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                            <span>{item.bagian}</span>
                            {item.isFixed && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9px] font-extrabold">
                                <Lock className="w-2.5 h-2.5" />
                                Tetap
                              </span>
                            )}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {item.nicknames.length === 0 ? (
                              <span className="text-[11px] text-stone-400">Tidak ada petugas</span>
                            ) : (
                              item.nicknames.map((nick) => (
                                <span
                                  key={nick}
                                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-extrabold text-stone-800 dark:text-stone-200"
                                >
                                  {nick}
                                </span>
                              ))
                            )}
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 border ${
                            isDone
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700'
                              : isRejected
                                ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700'
                                : 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                          }`}
                        >
                          {isDone ? 'Selesai ✓' : isRejected ? 'Diminta Ulang' : 'Belum Piket'}
                        </span>
                      </div>

                      {/* Area Bukti Foto */}
                      {isDone && rep?.photoUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxPhoto({
                              url: rep.photoUrl!,
                              title: `Bukti Piket: ${item.bagian}`,
                              subtitle: `Dikirim oleh ${rep.studentNickname || rep.studentName} • ${formatTime24(rep.submittedAt)} WIB (${selectedDate})`,
                              note: rep.note,
                            })
                          }
                          className="relative group w-full aspect-[4/3] rounded-xl overflow-hidden bg-stone-900 border border-emerald-200 dark:border-emerald-800 cursor-pointer block"
                        >
                          <img
                            src={rep.photoUrl}
                            alt={`Bukti piket ${item.bagian}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition flex items-center justify-center">
                            <span className="opacity-0 group-hover:opacity-100 transition px-3 py-1.5 rounded-xl bg-black/70 text-white text-[11px] font-bold flex items-center gap-1.5">
                              <ZoomIn className="w-3.5 h-3.5" />
                              Perbesar Foto
                            </span>
                          </div>
                        </button>
                      ) : isDone ? (
                        <div className="p-3 rounded-xl bg-emerald-100/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Ditandai selesai manual oleh Musyrif (tanpa foto).</span>
                        </div>
                      ) : (
                        <div className="aspect-[4/3] rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-white/60 dark:bg-stone-950/40 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                          <Camera className="w-7 h-7 text-stone-300 dark:text-stone-600" />
                          <p className="text-[11px] font-semibold text-stone-400">
                            {isRejected
                              ? 'Menunggu santri mengirim foto ulang'
                              : 'Belum ada foto bukti dikirim'}
                          </p>
                          {isRejected && rep?.reviewNote && (
                            <p className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60">
                              Catatan: {rep.reviewNote}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Info Pengirim & Catatan */}
                      {isDone && rep && (
                        <div className="text-[11px] text-stone-600 dark:text-stone-300 space-y-1">
                          <div className="flex items-center justify-between text-stone-500">
                            <span>
                              Pengirim:{' '}
                              <strong className="text-stone-800 dark:text-stone-200">
                                {rep.studentNickname || rep.studentName}
                              </strong>
                            </span>
                            <span className="font-mono flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTime24(rep.submittedAt)} WIB
                            </span>
                          </div>
                          {rep.note && (
                            <p className="p-2 rounded-lg bg-white/80 dark:bg-stone-900 border border-stone-200/70 dark:border-stone-800 italic text-[11px]">
                              &ldquo;{rep.note}&rdquo;
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Footer Aksi Musyrif */}
                    <div className="px-4 py-2.5 bg-white/70 dark:bg-stone-950/40 border-t border-stone-200/60 dark:border-stone-800 flex items-center justify-end gap-2">
                      {isDone ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setRejectModalTarget({
                              taskKey,
                              dateStr: selectedDate,
                              category: 'kebersihan',
                              bagian: item.bagian,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Minta Foto Ulang</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy || item.nicknames.length === 0}
                          onClick={() =>
                            handleManualDone({
                              taskKey,
                              category: 'kebersihan',
                              bagian: item.bagian,
                              nicknames: item.nicknames,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition disabled:opacity-40"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tandai Selesai Manual</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── BAGIAN 2: MONITORING PIKET UBUDIYAH ── */}
          <div className="bg-white dark:bg-[#0E1713] rounded-3xl border border-stone-200/80 dark:border-stone-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-stone-100 dark:border-stone-800">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0D7B5F] dark:text-emerald-400 flex items-center justify-center">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm sm:text-base text-stone-900 dark:text-stone-100">
                  Monitoring Piket Ubudiyah (Adzan &amp; Imam)
                </h2>
                <p className="text-[11px] text-stone-500">
                  Jadwal tetap mingguan • Tanpa kewajiban bukti foto
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ubudiyahList.map((item) => {
                const taskKey = `ubudiyah-${selectedDate}-${item.bagian}`;
                const rep = reportByKey.get(taskKey);
                const isDone = rep?.status === 'selesai';
                const isBusy = busyKey === taskKey;

                return (
                  <div
                    key={taskKey}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                      isDone
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-stone-50/70 dark:bg-stone-900/40 border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                        {item.bagian}
                      </p>
                      <p className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{item.scheduleTime} WIB</span>
                        <span>•</span>
                        <strong className="text-stone-800 dark:text-stone-200">
                          {item.nickname}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isDone ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setRejectModalTarget({
                              taskKey,
                              dateStr: selectedDate,
                              category: 'ubudiyah',
                              bagian: item.bagian,
                            })
                          }
                          title="Reset status"
                          className="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleManualDone({
                              taskKey,
                              category: 'ubudiyah',
                              bagian: item.bagian,
                              nicknames: [item.nickname],
                            })
                          }
                          className="px-2.5 py-1 rounded-xl bg-stone-200/80 dark:bg-stone-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-stone-700 dark:text-stone-300 text-[11px] font-bold cursor-pointer transition"
                        >
                          Belum
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL LIGHTBOX PERBESAR FOTO BUKTI ── */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl overflow-hidden max-w-2xl w-full shadow-2xl border border-stone-200 dark:border-stone-800"
          >
            <div className="p-4 bg-[#06241B] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm truncate">{lightboxPhoto.title}</h3>
                <p className="text-[11px] text-emerald-200/80 truncate">{lightboxPhoto.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-rose-500 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[70vh] overflow-hidden">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            {lightboxPhoto.note && (
              <div className="p-4 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-950 border-t border-stone-200 dark:border-stone-800">
                <strong>Catatan Santri:</strong> &ldquo;{lightboxPhoto.note}&rdquo;
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL MINTA FOTO ULANG / RESET ── */}
      {rejectModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-stone-900 dark:text-white">
                    Minta Ulang / Reset Status Piket?
                  </h3>
                  <p className="text-xs text-stone-500">
                    {rejectModalTarget.bagian} • {rejectModalTarget.dateStr}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalTarget(null)}
                className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                Catatan untuk Santri:
              </label>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Foto blur / lantai masih kotor, mohon foto ulang"
                className="w-full text-xs px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalTarget(null)}
                className="px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Ya, Minta Ulang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
