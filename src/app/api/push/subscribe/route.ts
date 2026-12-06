import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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
    const body = await req.json();
    const {
      subscription,
      userId,
      userName,
      role = 'santri',
      supabaseUrl,
      supabaseKey,
    } = body as {
      subscription?: {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      userId?: string;
      userName?: string;
      role?: string;
      supabaseUrl?: string;
      supabaseKey?: string;
    };

    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return NextResponse.json(
        { success: false, message: 'Data subscription browser tidak lengkap.' },
        { status: 400 }
      );
    }

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'User ID tidak ditemukan.' },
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

    const userAgent = req.headers.get('user-agent') || '';
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        user_name: userName || 'Pengguna',
        role,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        user_agent: userAgent.slice(0, 250),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      return NextResponse.json(
        {
          success: false,
          message: `Gagal menyimpan langganan notifikasi: ${error.message}`,
          code: error.code,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Notifikasi HP berhasil diaktifkan untuk perangkat ini.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan server.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const { endpoint, supabaseUrl, supabaseKey } = body as {
      endpoint?: string;
      supabaseUrl?: string;
      supabaseKey?: string;
    };

    if (!endpoint) {
      return NextResponse.json(
        { success: false, message: 'Endpoint tidak diberikan.' },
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

    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);

    return NextResponse.json({
      success: true,
      message: 'Notifikasi HP untuk perangkat ini telah dinonaktifkan.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan server.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
