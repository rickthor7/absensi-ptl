'use client';

import { getSupabaseConfig } from '@/lib/supabase/client';

/**
 * Konversi VAPID public key (base64url) menjadi Uint8Array untuk PushManager.subscribe
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeUserToPush(params: {
  userId: string;
  userName?: string;
  role?: string;
}): Promise<{ success: boolean; message: string }> {
  if (!isPushSupported()) {
    return {
      success: false,
      message: 'Browser perangkat ini belum mendukung notifikasi push.',
    };
  }

  let vapidPublicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
  if (!vapidPublicKey) {
    try {
      const keyRes = await fetch('/api/push/public-key', { cache: 'no-store' });
      if (keyRes.ok) {
        const keyData = (await keyRes.json()) as { publicKey?: string | null };
        vapidPublicKey = (keyData.publicKey || '').trim();
      }
    } catch {
      // ignore fallback fetch error
    }
  }

  if (!vapidPublicKey) {
    return {
      success: false,
      message:
        'Notifikasi push belum dikonfigurasi di server (NEXT_PUBLIC_VAPID_PUBLIC_KEY belum terbaca di Production Vercel).',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        success: false,
        message: 'Izin notifikasi ditolak. Aktifkan izin notifikasi di pengaturan browser HP Anda.',
      };
    }

    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const { url: supabaseUrl, anonKey: supabaseKey } = getSupabaseConfig();
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        userId: params.userId,
        userName: params.userName,
        role: params.role || 'santri',
        supabaseUrl,
        supabaseKey,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'Gagal menyimpan pengaturan notifikasi ke server.',
      };
    }

    return {
      success: true,
      message: 'Notifikasi HP berhasil diaktifkan!',
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan notifikasi.';
    return { success: false, message: msg };
  }
}

export async function unsubscribeUserFromPush(): Promise<{ success: boolean; message: string }> {
  try {
    const subscription = await getCurrentPushSubscription();
    if (!subscription) {
      return { success: true, message: 'Notifikasi sudah nonaktif.' };
    }

    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();

    const { url: supabaseUrl, anonKey: supabaseKey } = getSupabaseConfig();
    await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, supabaseUrl, supabaseKey }),
    });

    return { success: true, message: 'Notifikasi HP telah dimatikan.' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal mematikan notifikasi.';
    return { success: false, message: msg };
  }
}

/**
 * Mengirim push notification melalui API route server (non-blocking / fire-and-forget aman)
 */
export async function triggerPushNotification(params: {
  title: string;
  message: string;
  url?: string;
  tag?: string;
  targetRole?: string;
  targetUserId?: string;
}): Promise<{ success: boolean; sent?: number; message?: string }> {
  try {
    const { url: supabaseUrl, anonKey: supabaseKey } = getSupabaseConfig();
    const res = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...params,
        supabaseUrl,
        supabaseKey,
      }),
    });
    return await res.json();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal memicu notifikasi.';
    return { success: false, message: msg };
  }
}
