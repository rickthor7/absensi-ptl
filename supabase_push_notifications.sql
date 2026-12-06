-- Tabel penyimpanan langganan Web Push Notification per perangkat HP santri/musyrif
-- Jalankan script ini sekali di Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT,
  role TEXT DEFAULT 'santri',
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_role ON public.push_subscriptions(role);

-- Aktifkan RLS dengan policy akses API aplikasi
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public push subscription access" ON public.push_subscriptions;
CREATE POLICY "Allow public push subscription access"
  ON public.push_subscriptions
  FOR ALL
  USING (true)
  WITH CHECK (true);
