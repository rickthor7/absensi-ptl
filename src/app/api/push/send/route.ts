import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';

function getServerSupabase(reqSupabaseUrl?: string, reqSupabaseKey?: string) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || reqSupabaseUrl || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    reqSupabaseKey ||
    ''
  ).trim();

  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: NextRequest) {
  try {
    const publicKey = (
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      process.env.VAPID_PUBLIC_KEY ||
      ''
    ).trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@absenptl.web.id').trim();

    if (!publicKey || !privateKey) {
      return NextResponse.json(
        {
          success: false,
          skipped: true,
          message:
            'VAPID keys belum diatur di Environment Variables (NEXT_PUBLIC_VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY).',
        },
        { status: 200 }
      );
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

    const body = await req.json();
    const {
      title,
      message,
      url = '/santri',
      tag = 'absensi-ptl-notif',
      targetRole,
      targetUserId,
      supabaseUrl,
      supabaseKey,
    } = body as {
      title?: string;
      message?: string;
      url?: string;
      tag?: string;
      targetRole?: string;
      targetUserId?: string;
      supabaseUrl?: string;
      supabaseKey?: string;
    };

    if (!title || !message) {
      return NextResponse.json(
        { success: false, message: 'Title dan message wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getServerSupabase(supabaseUrl, supabaseKey);
    if (!supabase) {
      return NextResponse.json(
        { success: false, message: 'Konfigurasi Supabase belum tersedia di server.' },
        { status: 500 }
      );
    }

    let query = supabase.from('push_subscriptions').select('*');
    if (targetUserId) {
      query = query.eq('user_id', targetUserId);
    } else if (targetRole) {
      query = query.eq('role', targetRole);
    }

    const { data: subs, error } = await query;
    if (error) {
      return NextResponse.json(
        { success: false, message: `Gagal mengambil data subscriber: ${error.message}` },
        { status: 500 }
      );
    }

    if (!subs || subs.length === 0) {
      return NextResponse.json({
        success: true,
        sent: 0,
        failed: 0,
        message: 'Belum ada perangkat yang mengaktifkan notifikasi.',
      });
    }

    const payloadStr = JSON.stringify({
      title,
      body: message,
      url,
      tag,
    });

    let sent = 0;
    let failed = 0;
    const expiredEndpoints: string[] = [];

    await Promise.all(
      subs.map(async (sub: { endpoint: string; p256dh: string; auth: string }) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payloadStr
          );
          sent++;
        } catch (pushErr: unknown) {
          failed++;
          const statusCode =
            typeof pushErr === 'object' && pushErr !== null && 'statusCode' in pushErr
              ? Number((pushErr as { statusCode?: number }).statusCode)
              : 0;
          // 404 Not Found atau 410 Gone = langganan perangkat sudah dicabut/kedaluwarsa
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      })
    );

    if (expiredEndpoints.length > 0) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .in('endpoint', expiredEndpoints);
    }

    return NextResponse.json({
      success: true,
      sent,
      failed,
      cleaned: expiredEndpoints.length,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal mengirim notifikasi.';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
