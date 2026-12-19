import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { renderSlidePng } from '@/lib/card-news/render';
import { normalizeDeck, normalizeDesign } from '@/lib/card-news/validate';

export const maxDuration = 60;
export const runtime = 'nodejs';

/** 슬라이드 1장을 1080x1350 풀해상도 PNG 파일로 반환 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const deck = normalizeDeck(body.deck);
  const design = normalizeDesign(body.design);
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0 || index >= deck.slides.length) {
    return NextResponse.json({ error: '슬라이드 번호가 올바르지 않습니다.' }, { status: 400 });
  }

  try {
    const rendered = await renderSlidePng(deck, design, index, 1);
    const bytes = rendered.png;
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const filename = `card-news-${String(index + 1).padStart(2, '0')}.png`;
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Card news slide render error:', error);
    return NextResponse.json({ error: '이미지 렌더링에 실패했습니다.' }, { status: 500 });
  }
}
