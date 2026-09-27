import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  console.log('Prime HIT:', req.url);
  return new NextResponse('OK', { status: 200 });
}

export async function POST(req: Request) {
  console.log('Prime POST HIT:', req.url);
  try {
    const body = await req.text();
    console.log('Prime Body:', body);
  } catch {}
  return new NextResponse('OK', { status: 200 });
}
