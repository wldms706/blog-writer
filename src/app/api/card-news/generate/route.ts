import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { filterBannedWords, filterForeignWords, filterMedicalTerms } from '@/lib/prompts/filters';
import { buildCardNewsPrompt, buildDemoDeck, sanitizeInput } from '@/lib/card-news/prompts';
import { normalizeDeck, parseJsonLoose } from '@/lib/card-news/validate';
import type { CardNewsInput } from '@/lib/card-news/types';

export const maxDuration = 60;
export const runtime = 'nodejs';

const MODEL = 'claude-sonnet-4-6';

function clean(text: string): string {
  if (!text) return '';
  let out = filterMedicalTerms(text);
  out = filterForeignWords(out);
  out = filterBannedWords(out);
  return out.replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const input: CardNewsInput = {
    shopName: sanitizeInput(body.shopName, 40),
    instagramId: sanitizeInput(body.instagramId, 40),
    topic: sanitizeInput(body.topic, 80),
    painPoint: sanitizeInput(body.painPoint, 200),
    highlight: sanitizeInput(body.highlight, 200),
    offerDetail: sanitizeInput(body.offerDetail, 120),
    cta: sanitizeInput(body.cta, 40),
    slideCount: Number(body.slideCount) || 6,
    layout: body.layout === 'clean' || body.layout === 'impact' ? body.layout : 'editorial',
    mood: body.mood === 'modern' || body.mood === 'bold' ? body.mood : 'serif',
    demo: Boolean(body.demo),
  };

  if (!input.topic && !input.shopName) {
    return NextResponse.json({ error: '샵 이름이나 홍보할 주제를 입력해주세요.' }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  // 로컬 개발/데모: API 키가 없으면 샘플 카드뉴스로 바로 생성
  if (!apiKey || input.demo) {
    return NextResponse.json({
      deck: buildDemoDeck(input),
      demo: true,
      reason: !apiKey ? 'no_api_key' : 'demo_requested',
    });
  }

  try {
    const prompt = buildCardNewsPrompt(input);
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2048,
        temperature: 1,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('Card news Claude API error:', response.status, errText.slice(0, 500));
      return NextResponse.json({
        deck: buildDemoDeck(input),
        demo: true,
        reason: 'ai_error',
        warning: 'AI 생성에 실패해 샘플 문구로 대신 만들었습니다.',
      });
    }

    const data = await response.json();
    const text: string = data?.content?.[0]?.text || '';
    const parsed = parseJsonLoose(text) as Record<string, unknown>;
    const rawSlides = Array.isArray(parsed.slides) ? (parsed.slides as Record<string, unknown>[]) : [];
    if (rawSlides.length < 2) throw new Error('슬라이드가 부족합니다');

    // 의료·보장 표현 등 후처리 필터
    const filteredSlides = rawSlides.map((s) => ({
      ...s,
      kicker: clean(String(s.kicker ?? '')),
      headline: clean(String(s.headline ?? '')),
      body: clean(String(s.body ?? '')),
      badge: clean(String(s.badge ?? '')),
      cta: clean(String(s.cta ?? '')),
      bullets: Array.isArray(s.bullets) ? (s.bullets as unknown[]).map((b) => clean(String(b))) : undefined,
    }));

    const deck = normalizeDeck({
      seriesTitle: clean(String(parsed.series_title ?? parsed.seriesTitle ?? '')),
      englishAccent: parsed.english_accent ?? parsed.englishAccent,
      slides: filteredSlides,
    });

    return NextResponse.json({ deck, demo: false, model: MODEL });
  } catch (error) {
    console.error('Card news generate error:', error);
    return NextResponse.json({
      deck: buildDemoDeck(input),
      demo: true,
      reason: 'ai_parse_error',
      warning: 'AI 응답을 해석하지 못해 샘플 문구로 대신 만들었습니다.',
    });
  }
}
