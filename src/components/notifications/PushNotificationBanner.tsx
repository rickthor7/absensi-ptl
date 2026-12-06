'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, CheckCircle2, Loader2, Share, Smartphone } from 'lucide-react';
import { useStore } from '@/lib/store';
import {
  getCurrentPushSubscription,
  isIosDevice,
  isPushSupported,
  isStandalonePwa,
  subscribeUserToPush,
  triggerPushNotification,
  unsubscribeUserFromPush,
} from '@/lib/push';

export default function PushNotificationBanner() {
  const { currentUser } = useStore();
  const [supported, setSupported] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const ios = isIosDevice();
    const standalone = isStandalonePwa();

    if (ios && !standalone) {
      setIosNeedsInstall(true);
      setSupported(false);
      return;
    }

    const sup = isPushSupported();
    setSupported(sup);

    if (sup) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        setPermissionDenied(true);
      }
      getCurrentPushSubscription().then((sub) => {
        setIsSubscribed(Boolean(sub));
      });
    }
  }, []);

  if (!mounted) return null;

  // Panduan khusus iPhone yang belum Add to Home Screen
  if (iosNeedsInstall) {
    return (
      <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 p-3.5 sm:p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Smartphone className="w-4 h-4" />
        </div>
        <div className="space-y-1 text-xs">
          <p className="font-extrabold text-amber-900 dark:text-amber-200">
            Aktifkan Notifikasi di iPhone (iOS)
          </p>
          <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
            Agar notifikasi buka sesi absen muncul di layar HP iPhone Anda, ketuk ikon{' '}
            <Share className="w-3.5 h-3.5 inline-block mx-0.5 -mt-0.5" /> <strong>Share</strong> di
            Safari lalu pilih <strong>Add to Home Screen</strong>, kemudian buka aplikasi dari layar
            utama.
          </p>
        </div>
      </div>
    );
  }

  if (!supported) return null;

  const handleSubscribe = async () => {
    setIsLoading(true);
    setFeedback(null);
    const res = await subscribeUserToPush({
      userId: currentUser.id,
      userName: currentUser.full_name,
      role: currentUser.role,
    });
    setIsLoading(false);

    if (res.success) {
      setIsSubscribed(true);
      setPermissionDenied(false);
      setFeedback({ type: 'success', text: res.message });
    } else {
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        setPermissionDenied(true);
      }
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleUnsubscribe = async () => {
    setIsLoading(true);
    setFeedback(null);
    const res = await unsubscribeUserFromPush();
    setIsLoading(false);
    if (res.success) {
      setIsSubscribed(false);
      setFeedback({ type: 'success', text: res.message });
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleTestNotification = async () => {
    setIsTesting(true);
    setFeedback(null);
    const res = await triggerPushNotification({
      title: 'Tes Notifikasi Absensi PTL',
      message: `Assalamu'alaikum ${currentUser.nickname || currentUser.full_name}, notifikasi HP Anda sudah aktif!`,
      url: '/santri',
      tag: 'absensi-ptl-test',
      targetUserId: currentUser.id,
    });
    setIsTesting(false);

    if (res.success && (res.sent || 0) > 0) {
      setFeedback({ type: 'success', text: 'Notifikasi tes berhasil dikirim ke HP Anda.' });
    } else {
      setFeedback({
        type: 'error',
        text: res.message || 'Notifikasi belum terkirim. Pastikan VAPID key sudah diatur di Vercel.',
      });
    }
  };

  return (
    <div
      className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
        isSubscribed
          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60'
          : 'bg-white dark:bg-[#0E1713] border-stone-200/80 dark:border-stone-800 shadow-xs'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isSubscribed
                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-[#0D7B5F] dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
            }`}
          >
            {isSubscribed ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {isSubscribed ? 'Notifikasi HP Aktif' : 'Aktifkan Notifikasi di HP'}
              </h3>
              {isSubscribed && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  Terhubung
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
              {isSubscribed
                ? 'HP Anda akan otomatis menerima pengingat setiap Musyrif membuka sesi presensi.'
                : permissionDenied
                  ? 'Izin notifikasi diblokir browser. Buka pengaturan situs browser HP lalu izinkan Notifikasi.'
                  : 'Dapatkan notifikasi langsung di layar HP begitu Musyrif membuka sesi absen, meski browser ditutup.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSubscribed ? (
            <>
              <button
                type="button"
                onClick={handleTestNotification}
                disabled={isTesting || isLoading}
                className="px-3 py-2 rounded-xl bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isTesting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BellRing className="w-3.5 h-3.5 text-[#0D7B5F]" />
                )}
                <span>Tes Notif</span>
              </button>
              <button
                type="button"
                onClick={handleUnsubscribe}
                disabled={isLoading || isTesting}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200/80 dark:border-rose-800/60 text-xs font-bold text-rose-700 dark:text-rose-300 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
                <span>Matikan</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSubscribe}
              disabled={isLoading || permissionDenied}
              className="px-4 py-2 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5 text-emerald-200" />
              )}
              <span>Aktifkan Sekarang</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <p
          className={`mt-2.5 pt-2 border-t text-[11px] font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-200/60 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-200/60 dark:border-rose-800/40 text-rose-600 dark:text-rose-400'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
