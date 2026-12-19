import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { renderDeckPngs } from '@/lib/card-news/render';
import { normalizeDeck, normalizeDesign } from '@/lib/card-news/validate';

export const maxDuration = 60;
export const runtime = 'nodejs';

/** 전체 슬라이드 반고해상도(540x675) 미리보기 PNG를 data URL로 반환 */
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
  const scale = body.scale === 1 ? 1 : 0.5;

  try {
    const rendered = await renderDeckPngs(deck, design, scale);
    return NextResponse.json({
      width: rendered[0]?.width ?? 540,
      height: rendered[0]?.height ?? 675,
      images: rendered.map((r) => ({
        index: r.index,
        width: r.width,
        height: r.height,
        dataUrl: `data:image/png;base64,${r.png.toString('base64')}`,
      })),
    });
  } catch (error) {
    console.error('Card news preview render error:', error);
    return NextResponse.json({ error: '미리보기 렌더링에 실패했습니다.' }, { status: 500 });
  }
}
