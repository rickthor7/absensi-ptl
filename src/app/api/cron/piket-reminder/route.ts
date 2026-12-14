import { NextRequest, NextResponse, connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';
import { getWibDateStr, getWibTimeParts } from '@/lib/schedule';
import {
  addDaysToDateStr,
  getKebersihanForDate,
  getUbudiyahForDate,
  matchesStudentNickname,
} from '@/lib/piket';
import { Profile } from '@/types';

type ReminderSlot = 'kebersihan' | 'maghrib' | 'isya' | 'subuh_besok';

function detectSlotFromWibHour(hour: number): ReminderSlot | null {
  if (hour >= 3 && hour <= 5) return 'kebersihan';
  if (hour >= 12 && hour <= 13) return 'maghrib';
  if (hour >= 14 && hour <= 15) return 'isya';
  if (hour >= 21 && hour <= 23) return 'subuh_besok';
  return null;
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    // Opsional proteksi dengan CRON_SECRET jika diatur di Vercel
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret) {
      const authHeader = req.headers.get('authorization');
      const querySecret = req.nextUrl.searchParams.get('secret');
      if (authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
        return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
      }
    }

    const publicKey = (
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      process.env.VAPID_PUBLIC_KEY ||
      ''
    ).trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@absenptl.web.id').trim();

    if (!publicKey || !privateKey) {
      return NextResponse.json({
        success: false,
        message: 'VAPID keys belum diatur di Environment Variables.',
      });
    }

    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const supabaseKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      ''
    ).trim();

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({
        success: false,
        message: 'Konfigurasi Supabase belum diatur di server.',
      });
    }

    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const now = new Date();
    const todayStr = getWibDateStr(now);
    const wibTime = getWibTimeParts(now);

    const requestedSlot = req.nextUrl.searchParams.get('slot') as ReminderSlot | null;
    const activeSlot = requestedSlot || detectSlotFromWibHour(wibTime.hours);

    if (!activeSlot) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: `Tidak ada jadwal notifikasi piket pada jam ${wibTime.hours}:${String(wibTime.minutes).padStart(2, '0')} WIB.`,
      });
    }

    // Kumpulkan daftar target (nickname + pesan notif) sesuai slot
    const targets: Array<{ nickname: string; title: string; body: string; url: string; tag: string }> = [];

    if (activeSlot === 'kebersihan') {
      const list = getKebersihanForDate(todayStr);
      for (const item of list) {
        for (const nick of item.nicknames) {
          targets.push({
            nickname: nick,
            title: `Pengingat Piket Kebersihan: ${item.bagian}`,
            body: `Assalamu'alaikum ${nick}, hari ini jadwal piket kebersihan Anda (${item.bagian}). Ketuk untuk konfirmasi setelah selesai.`,
            url: '/santri',
            tag: `piket-kebersihan-${todayStr}-${item.bagian}`,
          });
        }
      }
    } else if (activeSlot === 'maghrib' || activeSlot === 'isya') {
      const list = getUbudiyahForDate(todayStr).filter((u) => u.slot === activeSlot);
      for (const item of list) {
        targets.push({
          nickname: item.nickname,
          title: `Pengingat Piket Ubudiyah: ${item.bagian}`,
          body: `Assalamu'alaikum ${item.nickname}, 5 jam lagi giliran Anda bertugas ${item.bagian} (${item.scheduleTime} WIB). Mohon bersiap.`,
          url: '/santri/piket',
          tag: `piket-ubudiyah-${todayStr}-${item.bagian}`,
        });
      }
    } else if (activeSlot === 'subuh_besok') {
      const tomorrowStr = addDaysToDateStr(todayStr, 1);
      const list = getUbudiyahForDate(tomorrowStr).filter((u) => u.slot === 'subuh');
      for (const item of list) {
        targets.push({
          nickname: item.nickname,
          title: `Persiapan Besok Subuh: ${item.bagian}`,
          body: `Assalamu'alaikum ${item.nickname}, besok Subuh (${item.scheduleTime} WIB) giliran Anda bertugas ${item.bagian}. Jangan lupa pasang alarm ya!`,
          url: '/santri/piket',
          tag: `piket-ubudiyah-${tomorrowStr}-${item.bagian}`,
        });
      }
    }

    if (targets.length === 0) {
      return NextResponse.json({
        success: true,
        slot: activeSlot,
        sent: 0,
        message: 'Tidak ada jadwal piket pada hari/slot ini (Sabtu/Ahad libur).',
      });
    }

    const [{ data: profilesData }, { data: subsData }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, nickname, role').eq('role', 'santri'),
      supabase.from('push_subscriptions').select('*'),
    ]);

    const santriProfiles = (profilesData || []) as Partial<Profile>[];
    const subscriptions = (subsData || []) as Array<{
      user_id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
    }>;

    let sent = 0;
    let failed = 0;
    const expiredEndpoints: string[] = [];

    for (const target of targets) {
      const matchedProfile = santriProfiles.find((p) => matchesStudentNickname(target.nickname, p));
      if (!matchedProfile?.id) continue;

      const userSubs = subscriptions.filter((s) => s.user_id === matchedProfile.id);
      for (const sub of userSubs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            JSON.stringify({
              title: target.title,
              body: target.body,
              url: target.url,
              tag: target.tag,
            })
          );
          sent++;
        } catch (err: unknown) {
          failed++;
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      }
    }

    if (expiredEndpoints.length > 0) {
      await supabase.from('push_subscriptions').delete().in('endpoint', expiredEndpoints);
    }

    return NextResponse.json({
      success: true,
      slot: activeSlot,
      date: todayStr,
      targetsCount: targets.length,
      sent,
      failed,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal menjalankan cron pengingat piket.';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
