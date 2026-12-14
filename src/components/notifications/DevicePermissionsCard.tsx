'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  Share,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react';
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

type PermissionKey = 'location' | 'camera' | 'notification';
type PermissionStateValue = 'checking' | 'granted' | 'prompt' | 'denied' | 'ios-install' | 'unsupported';

interface PermissionMeta {
  key: PermissionKey;
  label: string;
  purpose: string;
  browserSettingLabel: string;
}

const PERMISSION_META: Record<PermissionKey, PermissionMeta> = {
  location: {
    key: 'location',
    label: 'Lokasi',
    purpose: 'verifikasi radius GPS saat absen hadir',
    browserSettingLabel: 'Lokasi (Location)',
  },
  camera: {
    key: 'camera',
    label: 'Kamera',
    purpose: 'foto selfie absen dan bukti piket kebersihan',
    browserSettingLabel: 'Kamera (Camera)',
  },
  notification: {
    key: 'notification',
    label: 'Notifikasi',
    purpose: 'pengingat buka sesi absen dan jadwal piket',
    browserSettingLabel: 'Notifikasi (Notifications)',
  },
};

export default function DevicePermissionsCard() {
  const { currentUser } = useStore();
  const [mounted, setMounted] = useState(false);
  const [isIos, setIsIos] = useState(false);

  const [statuses, setStatuses] = useState<Record<PermissionKey, PermissionStateValue>>({
    location: 'checking',
    camera: 'checking',
    notification: 'checking',
  });

  const [busyKey, setBusyKey] = useState<PermissionKey | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [isTestingNotif, setIsTestingNotif] = useState(false);
  const [isUnsubscribing, setIsUnsubscribing] = useState(false);
  const [guideKey, setGuideKey] = useState<PermissionKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  const guideDialogRef = useRef<HTMLDialogElement | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogTitleId = useId();

  const showFeedback = useCallback(
    (type: 'success' | 'error' | 'info', text: string, autoClearMs = 4500) => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      setFeedback({ type, text });
      if (autoClearMs > 0) {
        feedbackTimerRef.current = setTimeout(() => {
          setFeedback(null);
        }, autoClearMs);
      }
    },
    []
  );

  const checkLocationStatus = useCallback(async (): Promise<PermissionStateValue> => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return 'unsupported';
    }
    try {
      if (navigator.permissions?.query) {
        const res = await navigator.permissions.query({ name: 'geolocation' });
        return res.state;
      }
    } catch {
      // Fallback for browsers where permissions.query('geolocation') throws
    }
    return 'prompt';
  }, []);

  const checkCameraStatus = useCallback(async (): Promise<PermissionStateValue> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      if (navigator.permissions?.query) {
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        return res.state;
      }
    } catch {
      // Safari / Firefox fallback via enumerateDevices label inspection
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasGrantedVideo = devices.some((d) => d.kind === 'videoinput' && Boolean(d.label));
        if (hasGrantedVideo) return 'granted';
      } catch {
        // ignore enumerateDevices errors
      }
    }
    return 'prompt';
  }, []);

  const checkNotificationStatus = useCallback(async (): Promise<PermissionStateValue> => {
    const ios = isIosDevice();
    const standalone = isStandalonePwa();
    if (ios && !standalone) {
      return 'ios-install';
    }
    if (!isPushSupported()) {
      return 'unsupported';
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      return 'denied';
    }
    const sub = await getCurrentPushSubscription();
    if (sub && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      return 'granted';
    }
    return 'prompt';
  }, []);

  const refreshAllStatuses = useCallback(
    async (manualRefresh = false) => {
      if (manualRefresh) setIsRefreshing(true);
      const [loc, cam, notif] = await Promise.all([
        checkLocationStatus(),
        checkCameraStatus(),
        checkNotificationStatus(),
      ]);
      setStatuses((prev) => ({
        location:
          !manualRefresh &&
          loc === 'prompt' &&
          (prev.location === 'granted' || prev.location === 'denied')
            ? prev.location
            : loc,
        camera:
          !manualRefresh &&
          cam === 'prompt' &&
          (prev.camera === 'granted' || prev.camera === 'denied')
            ? prev.camera
            : cam,
        notification: notif,
      }));
      if (manualRefresh) setIsRefreshing(false);
    },
    [checkCameraStatus, checkLocationStatus, checkNotificationStatus]
  );

  // Initial check + live permission listeners + re-check on returning to tab
  useEffect(() => {
    setMounted(true);
    setIsIos(isIosDevice());
    void refreshAllStatuses(false);

    const permissionCleanups: Array<() => void> = [];
    const registerWatcher = async (name: PermissionName, key: PermissionKey) => {
      try {
        if (!navigator.permissions?.query) return;
        const statusObj = await navigator.permissions.query({ name });
        const handler = () => {
          if (key === 'notification') {
            void checkNotificationStatus().then((val) =>
              setStatuses((prev) => ({ ...prev, notification: val }))
            );
          } else {
            setStatuses((prev) => ({ ...prev, [key]: statusObj.state }));
          }
        };
        statusObj.addEventListener('change', handler);
        permissionCleanups.push(() => statusObj.removeEventListener('change', handler));
      } catch {
        // Unsupported permission name in this browser
      }
    };

    void registerWatcher('geolocation', 'location');
    void registerWatcher('camera' as PermissionName, 'camera');
    void registerWatcher('notifications', 'notification');

    const handlePushSync = (e: Event) => {
      const detail = (e as CustomEvent<{ subscribed: boolean }>).detail;
      if (detail && typeof detail.subscribed === 'boolean') {
        if (detail.subscribed) {
          setStatuses((prev) => ({ ...prev, notification: 'granted' }));
        } else {
          void checkNotificationStatus().then((val) =>
            setStatuses((prev) => ({ ...prev, notification: val }))
          );
          setShowNotifMenu(false);
        }
      }
    };

    const handleReturnToTab = () => {
      if (document.visibilityState === 'visible') {
        void refreshAllStatuses(false);
      }
    };

    window.addEventListener('absensi-push-status-changed', handlePushSync);
    document.addEventListener('visibilitychange', handleReturnToTab);
    window.addEventListener('focus', handleReturnToTab);

    return () => {
      window.removeEventListener('absensi-push-status-changed', handlePushSync);
      document.removeEventListener('visibilitychange', handleReturnToTab);
      window.removeEventListener('focus', handleReturnToTab);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      permissionCleanups.forEach((cleanup) => cleanup());
    };
  }, [checkNotificationStatus, refreshAllStatuses]);

  // Open / close native <dialog> when guideKey changes + Safari closedby fallback
  useEffect(() => {
    const dialog = guideDialogRef.current;
    if (!dialog) return;

    if (guideKey) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [guideKey]);

  useEffect(() => {
    const dialog = guideDialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      setGuideKey(null);
    };
    dialog.addEventListener('close', handleNativeClose);

    // Fallback light-dismiss for Safari (which does not support closedby="any" yet)
    let cleanupOutside: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupOutside = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      cleanupOutside?.();
    };
  }, [mounted]);

  const broadcastPushStatus = (subscribed: boolean) => {
    window.dispatchEvent(
      new CustomEvent('absensi-push-status-changed', { detail: { subscribed } })
    );
  };

  // ── Request Handlers ──
  const handleLocationClick = () => {
    const state = statuses.location;
    if (state === 'unsupported') {
      showFeedback('error', 'Browser perangkat ini tidak mendukung akses lokasi GPS.');
      return;
    }
    if (state === 'denied') {
      setGuideKey('location');
      return;
    }
    if (state === 'granted') {
      void refreshAllStatuses(false);
      showFeedback('success', 'Izin lokasi GPS sudah aktif dan siap digunakan absen.');
      return;
    }

    setBusyKey('location');
    navigator.geolocation.getCurrentPosition(
      () => {
        setBusyKey(null);
        setStatuses((prev) => ({ ...prev, location: 'granted' }));
        showFeedback('success', 'Izin lokasi GPS berhasil diaktifkan.');
      },
      (err) => {
        setBusyKey(null);
        if (err.code === err.PERMISSION_DENIED) {
          setStatuses((prev) => ({ ...prev, location: 'denied' }));
          setGuideKey('location');
        } else if (err.code === err.POSITION_UNAVAILABLE || err.code === err.TIMEOUT) {
          showFeedback(
            'error',
            'GPS HP belum menyala atau sinyal lemah. Nyalakan Lokasi/GPS di HP lalu coba lagi.'
          );
        } else {
          showFeedback('error', 'Gagal mengakses lokasi. Silakan coba lagi.');
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleCameraClick = async () => {
    const state = statuses.camera;
    if (state === 'unsupported') {
      showFeedback('error', 'Browser perangkat ini tidak mendukung akses kamera.');
      return;
    }
    if (state === 'denied') {
      setGuideKey('camera');
      return;
    }
    if (state === 'granted') {
      await refreshAllStatuses(false);
      showFeedback('success', 'Izin kamera sudah aktif untuk absen selfie & foto piket.');
      return;
    }

    setBusyKey('camera');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getTracks().forEach((track) => track.stop());
      setStatuses((prev) => ({ ...prev, camera: 'granted' }));
      showFeedback('success', 'Izin kamera berhasil diaktifkan.');
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setStatuses((prev) => ({ ...prev, camera: 'denied' }));
        setGuideKey('camera');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        showFeedback('error', 'Kamera tidak ditemukan pada perangkat ini.');
      } else {
        showFeedback('error', 'Kamera sedang digunakan aplikasi lain atau tidak dapat dibuka.');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleNotificationClick = async () => {
    const state = statuses.notification;
    if (state === 'unsupported') {
      showFeedback('error', 'Browser ini belum mendukung notifikasi push.');
      return;
    }
    if (state === 'denied' || state === 'ios-install') {
      setGuideKey('notification');
      return;
    }
    if (state === 'granted') {
      setShowNotifMenu((prev) => !prev);
      return;
    }

    setBusyKey('notification');
    const res = await subscribeUserToPush({
      userId: currentUser.id,
      userName: currentUser.full_name,
      role: currentUser.role,
    });
    setBusyKey(null);

    if (res.success) {
      setStatuses((prev) => ({ ...prev, notification: 'granted' }));
      broadcastPushStatus(true);
      showFeedback('success', res.message);
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      setStatuses((prev) => ({ ...prev, notification: 'denied' }));
      setGuideKey('notification');
    } else {
      showFeedback('error', res.message, 6000);
    }
  };

  const handleTestNotification = async () => {
    setIsTestingNotif(true);
    const res = await triggerPushNotification({
      title: 'Tes Notifikasi Absensi PTL',
      message: `Assalamu'alaikum ${currentUser.nickname || currentUser.full_name}, notifikasi HP Anda sudah aktif!`,
      url: '/santri',
      tag: 'absensi-ptl-test',
      targetUserId: currentUser.id,
    });
    setIsTestingNotif(false);

    if (res.success && (res.sent || 0) > 0) {
      showFeedback('success', 'Notifikasi tes berhasil dikirim ke HP Anda.');
    } else {
      showFeedback('error', res.message || 'Notifikasi tes belum terkirim.');
    }
  };

  const handleUnsubscribeNotification = async () => {
    setIsUnsubscribing(true);
    const res = await unsubscribeUserFromPush();
    setIsUnsubscribing(false);

    if (res.success) {
      setStatuses((prev) => ({ ...prev, notification: 'prompt' }));
      setShowNotifMenu(false);
      broadcastPushStatus(false);
      showFeedback('info', res.message);
    } else {
      showFeedback('error', res.message);
    }
  };

  if (!mounted) return null;

  const allKeys: PermissionKey[] = ['location', 'camera', 'notification'];
  const activeCount = allKeys.filter((k) => statuses[k] === 'granted').length;
  const deniedCount = allKeys.filter((k) => statuses[k] === 'denied').length;
  const isChecking = allKeys.some((k) => statuses[k] === 'checking');
  const allReady = !isChecking && activeCount === allKeys.length;

  const getTileConfig = (key: PermissionKey) => {
    const st = statuses[key];
    const icon =
      key === 'location' ? (
        <MapPin className="w-4 h-4 shrink-0" />
      ) : key === 'camera' ? (
        <Camera className="w-4 h-4 shrink-0" />
      ) : st === 'granted' ? (
        <BellRing className="w-4 h-4 shrink-0" />
      ) : (
        <Bell className="w-4 h-4 shrink-0" />
      );

    if (st === 'granted') {
      return {
        icon,
        badge: 'Aktif',
        tileClass:
          'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-300 dark:hover:border-emerald-700',
        iconClass: 'bg-emerald-100 dark:bg-emerald-900/60 text-[#0D7B5F] dark:text-emerald-300',
        badgeClass: 'text-emerald-700 dark:text-emerald-300',
        dotClass: 'bg-emerald-500',
      };
    }

    if (st === 'denied') {
      return {
        icon,
        badge: 'Diblokir',
        tileClass:
          'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 hover:border-rose-300 dark:hover:border-rose-700',
        iconClass: 'bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300',
        badgeClass: 'text-rose-600 dark:text-rose-300',
        dotClass: 'bg-rose-500',
      };
    }

    if (st === 'ios-install') {
      return {
        icon: <Smartphone className="w-4 h-4 shrink-0" />,
        badge: 'Pasang',
        tileClass:
          'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 hover:border-amber-300 dark:hover:border-amber-700',
        iconClass: 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300',
        badgeClass: 'text-amber-700 dark:text-amber-300',
        dotClass: 'bg-amber-500',
      };
    }

    if (st === 'unsupported') {
      return {
        icon,
        badge: 'N/A',
        tileClass:
          'bg-stone-50 dark:bg-stone-900/40 border-stone-200/70 dark:border-stone-800 opacity-70',
        iconClass: 'bg-stone-100 dark:bg-stone-800 text-stone-400',
        badgeClass: 'text-stone-400',
        dotClass: 'bg-stone-400',
      };
    }

    // 'prompt' or 'checking'
    return {
      icon,
      badge: st === 'checking' ? '...' : 'Belum',
      tileClass:
        'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/70 dark:border-amber-800/50 hover:border-amber-300 dark:hover:border-amber-700',
      iconClass: 'bg-amber-100/90 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
      badgeClass: 'text-amber-700 dark:text-amber-300',
      dotClass: 'bg-amber-500',
    };
  };

  const handleTileClick = (key: PermissionKey) => {
    if (key === 'location') {
      handleLocationClick();
    } else if (key === 'camera') {
      void handleCameraClick();
    } else {
      void handleNotificationClick();
    }
  };

  const activeGuideMeta = guideKey ? PERMISSION_META[guideKey] : null;
  const isGuideIosInstall = guideKey === 'notification' && statuses.notification === 'ios-install';

  return (
    <>
      <section
        aria-label="Izin Akses Perangkat"
        className="rounded-2xl bg-white dark:bg-[#0E1713] border border-stone-200/80 dark:border-stone-800 p-3.5 sm:p-4 shadow-xs space-y-3"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                allReady
                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-[#0D7B5F] dark:text-emerald-300'
                  : deniedCount > 0
                    ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300'
                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 leading-tight truncate">
                Izin Akses Perangkat
              </h3>
              <p className="text-[10px] sm:text-[11px] text-stone-500 dark:text-stone-400 truncate">
                {allReady
                  ? 'Ketuk Notifikasi jika ingin tes atau matikan'
                  : deniedCount > 0
                    ? 'Ketuk item merah untuk panduan membuka blokir'
                    : 'Ketuk item kuning untuk mengaktifkan izin'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isChecking && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  allReady
                    ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                    : deniedCount > 0
                      ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
                }`}
              >
                {allReady ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Semua Siap</span>
                  </>
                ) : deniedCount > 0 ? (
                  <>
                    <AlertCircle className="w-3 h-3" />
                    <span>{deniedCount} Diblokir</span>
                  </>
                ) : (
                  <span>
                    {activeCount}/{allKeys.length} Aktif
                  </span>
                )}
              </span>
            )}

            <button
              type="button"
              onClick={() => void refreshAllStatuses(true)}
              disabled={isRefreshing}
              aria-label="Cek ulang izin perangkat"
              title="Cek ulang status izin"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 3 Compact Permission Tiles */}
        <div className="grid grid-cols-3 gap-2">
          {allKeys.map((key) => {
            const meta = PERMISSION_META[key];
            const cfg = getTileConfig(key);
            const isLoadingTile = busyKey === key;
            const isNotifMenuActive = key === 'notification' && showNotifMenu && statuses.notification === 'granted';

            return (
              <button
                key={key}
                type="button"
                disabled={isLoadingTile}
                onClick={() => handleTileClick(key)}
                className={`rounded-xl border px-2.5 py-2 text-left transition cursor-pointer active:scale-[0.98] disabled:opacity-60 flex items-center gap-2 min-w-0 ${cfg.tileClass} ${
                  isNotifMenuActive ? 'ring-2 ring-[#0D7B5F]/40' : ''
                }`}
              >
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${cfg.iconClass}`}
                >
                  {isLoadingTile ? <Loader2 className="w-4 h-4 animate-spin" /> : cfg.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] sm:text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate leading-tight">
                    {meta.label}
                  </div>
                  <div className={`flex items-center gap-1 text-[10px] font-bold mt-0.5 ${cfg.badgeClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dotClass}`} />
                    <span className="truncate">{cfg.badge}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Action Strip for Active Notification (shown only when Notifikasi tile is tapped) */}
        {showNotifMenu && statuses.notification === 'granted' && (
          <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 animate-in-fade">
            <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-[#0D7B5F]" />
              <span>Pengaturan Notifikasi HP</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleTestNotification()}
                disabled={isTestingNotif || isUnsubscribing}
                className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-[11px] font-bold text-stone-700 dark:text-stone-200 transition flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {isTestingNotif ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <BellRing className="w-3 h-3 text-[#0D7B5F]" />
                )}
                <span>Tes Notif</span>
              </button>
              <button
                type="button"
                onClick={() => void handleUnsubscribeNotification()}
                disabled={isUnsubscribing || isTestingNotif}
                className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200/70 dark:border-rose-800/60 text-[11px] font-bold text-rose-700 dark:text-rose-300 transition flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {isUnsubscribing ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <BellOff className="w-3 h-3" />
                )}
                <span>Matikan</span>
              </button>
            </div>
          </div>
        )}

        {/* Brief Feedback Message */}
        {feedback && (
          <p
            className={`pt-2 border-t text-[11px] font-semibold ${
              feedback.type === 'success'
                ? 'border-emerald-100 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                : feedback.type === 'error'
                  ? 'border-rose-100 dark:border-rose-900/40 text-rose-600 dark:text-rose-400'
                  : 'border-stone-100 dark:border-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </section>

      {/* Native <dialog> Modal for Blocked Permissions / iOS PWA Guide */}
      <dialog
        ref={guideDialogRef}
        aria-labelledby={dialogTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#0E1713] p-0 text-stone-900 dark:text-stone-100 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-xs"
      >
        {activeGuideMeta && (
          <div>
            {/* Modal Header */}
            <div className="bg-gradient-to-br from-[#06241B] via-[#0B3D2E] to-[#146B50] p-4 sm:p-5 text-white relative">
              <form method="dialog">
                <button
                  type="submit"
                  aria-label="Tutup panduan"
                  className="absolute top-3.5 right-3.5 p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center mb-2.5 text-[#E0B45C]">
                {isGuideIosInstall ? (
                  <Smartphone className="w-5 h-5" />
                ) : (
                  <SlidersHorizontal className="w-5 h-5" />
                )}
              </div>

              <h1 id={dialogTitleId} className="text-sm sm:text-base font-black tracking-tight pr-8">
                {isGuideIosInstall
                  ? 'Pasang di Layar Utama iPhone'
                  : `Izin ${activeGuideMeta.label} Diblokir Browser`}
              </h1>
              <p className="text-[11px] sm:text-xs text-emerald-100/90 mt-1 leading-relaxed">
                {isGuideIosInstall
                  ? 'iPhone memerlukan aplikasi dipasang ke Layar Utama terlebih dahulu agar notifikasi HP bisa aktif.'
                  : `Diperlukan untuk ${activeGuideMeta.purpose}. Karena sebelumnya ditolak, izin perlu dibuka ulang dari pengaturan browser.`}
              </p>
            </div>

            {/* Steps */}
            <div className="p-4 sm:p-5 space-y-3">
              {isGuideIosInstall ? (
                <ol className="space-y-2 text-xs text-stone-700 dark:text-stone-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-3.5 leading-relaxed">
                  <li>
                    <strong>1.</strong> Ketuk ikon{' '}
                    <Share className="w-3.5 h-3.5 inline-block mx-0.5 -mt-0.5" />{' '}
                    <strong>Share</strong> di bagian bawah Safari.
                  </li>
                  <li>
                    <strong>2.</strong> Pilih <strong>Add to Home Screen</strong> (Tambah ke Layar
                    Utama).
                  </li>
                  <li>
                    <strong>3.</strong> Buka web dari ikon layar utama, lalu ketuk{' '}
                    <strong>Notifikasi</strong>.
                  </li>
                </ol>
              ) : isIos ? (
                <ol className="space-y-2 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 rounded-2xl p-3.5 leading-relaxed">
                  <li>
                    <strong>1.</strong> Ketuk ikon <strong>aA</strong> atau{' '}
                    <strong>Pengaturan Situs</strong> di bilah alamat Safari (atau buka{' '}
                    <strong>Settings → Safari</strong>).
                  </li>
                  <li>
                    <strong>2.</strong> Ubah izin{' '}
                    <strong>{activeGuideMeta.browserSettingLabel}</strong> menjadi{' '}
                    <strong>Izinkan (Allow)</strong>.
                  </li>
                  <li>
                    <strong>3.</strong> Kembali ke halaman ini lalu ketuk{' '}
                    <strong>Muat Ulang</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 rounded-2xl p-3.5 leading-relaxed">
                  <li>
                    <strong>1.</strong> Ketuk ikon <strong>pengaturan / gembok</strong> di sebelah
                    kiri alamat website (bagian atas Chrome).
                  </li>
                  <li>
                    <strong>2.</strong> Pilih <strong>Izin / Permissions</strong>, lalu aktifkan{' '}
                    <strong>{activeGuideMeta.browserSettingLabel}</strong> ke{' '}
                    <strong>Izinkan (Allow)</strong>.
                  </li>
                  <li>
                    <strong>3.</strong> Ketuk tombol <strong>Muat Ulang</strong> di bawah ini.
                  </li>
                </ol>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  autoFocus
                  onClick={async () => {
                    await refreshAllStatuses(true);
                    guideDialogRef.current?.close();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-[#0D7B5F] hover:bg-[#0A664E] text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Cek Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="py-2.5 px-3 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold transition cursor-pointer"
                >
                  Muat Ulang
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
