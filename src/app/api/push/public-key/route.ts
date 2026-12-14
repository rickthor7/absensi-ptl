import { NextResponse, connection } from 'next/server';

export async function GET() {
  await connection();
  const publicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VAPID_PUBLIC_KEY ||
    ''
  ).trim();
  const hasPrivateKey = Boolean((process.env.VAPID_PRIVATE_KEY || '').trim());

  return NextResponse.json({
    publicKey: publicKey || null,
    hasPublicKey: Boolean(publicKey),
    hasPrivateKey,
  });
}
