import { normalizeHex } from './presets';
import type {
  CardNewsDeck,
  CardNewsDesign,
  CardNewsSlide,
  FontMood,
  LayoutSkeleton,
  SlideRole,
} from './types';

const VALID_LAYOUTS: LayoutSkeleton[] = ['editorial', 'clean', 'impact'];
const VALID_MOODS: FontMood[] = ['serif', 'modern', 'bold'];
const VALID_ROLES: SlideRole[] = ['cover', 'pain', 'fact', 'method', 'proof', 'content', 'cta'];
const VALID_PRESETS = ['terracotta', 'cherry', 'modern_black', 'cream_beige', 'custom'];

function clampText(input: unknown, max: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

function limitLines(text: string, maxLines: number, maxLineLen: number): string {
  return text
    .split('\n')
    .slice(0, maxLines)
    .map((line) => line.trim().slice(0, maxLineLen))
    .filter((line, i, arr) => line.length > 0 || (i > 0 && i < arr.length - 1))
    .join('\n')
    .trim();
}

export function normalizeSlide(raw: unknown, index: number, total: number): CardNewsSlide {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  let role = VALID_ROLES.includes(r.role as SlideRole) ? (r.role as SlideRole) : 'content';
  if (index === 0) role = 'cover';
  if (index === total - 1 && role !== 'cta') role = 'cta';

  const headlineRaw = clampText(r.headline, 80) || '제목을 입력해주세요';
  const headline = limitLines(headlineRaw, 2, 20) || '제목을 입력해주세요';
  const body = limitLines(clampText(r.body, 220), 3, 30);
  const bullets = Array.isArray(r.bullets)
    ? (r.bullets as unknown[])
        .map((b) => clampText(b, 44))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return {
    role,
    kicker: clampText(r.kicker, 24),
    headline,
    body,
    bullets: bullets.length ? bullets : undefined,
    badge: clampText(r.badge, 24),
    cta: clampText(r.cta, 24),
    accent: clampText(r.accent, 28),
  };
}

export function normalizeDeck(raw: unknown): CardNewsDeck {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSlides = Array.isArray(r.slides) ? r.slides : [];
  const slides = rawSlides.slice(0, 8).map((s, i) => normalizeSlide(s, i, rawSlides.slice(0, 8).length));
  if (slides.length < 2) {
    slides.length = 0;
    slides.push(
      { role: 'cover', headline: clampText(r.seriesTitle, 40) || '오늘의 이야기', body: '', kicker: '', badge: '', cta: '', accent: '' },
      { role: 'cta', headline: '지금 확인하세요', body: '', kicker: '', badge: '', cta: '예약하기', accent: '' },
    );
  }
  return {
    seriesTitle: clampText(r.seriesTitle ?? r.series_title, 60) || slides[0].headline.replace(/\n/g, ' '),
    englishAccent: clampText(r.englishAccent ?? r.english_accent, 28) || undefined,
    slides,
  };
}

export function normalizeDesign(raw: unknown): CardNewsDesign {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const layout = VALID_LAYOUTS.includes(r.layout as LayoutSkeleton) ? (r.layout as LayoutSkeleton) : 'editorial';
  const mood = VALID_MOODS.includes(r.mood as FontMood) ? (r.mood as FontMood) : 'serif';
  const preset = VALID_PRESETS.includes(r.preset as string) ? (r.preset as CardNewsDesign['preset']) : 'terracotta';

  let photoDataUrl: string | null = null;
  if (typeof r.photoDataUrl === 'string' && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(r.photoDataUrl.slice(0, 64))) {
    if (r.photoDataUrl.length <= 6_000_000) photoDataUrl = r.photoDataUrl;
  }

  const photoOnRaw = r.photoOn;
  const photoOn: CardNewsDesign['photoOn'] =
    photoOnRaw === 'all' || photoOnRaw === 'none' || photoOnRaw === 'cover' ? photoOnRaw : 'cover';

  return {
    layout,
    mood,
    preset,
    customBg: normalizeHex(r.customBg, '#F6EEE5'),
    customAccent: normalizeHex(r.customAccent, '#C0693C'),
    shopName: clampText(r.shopName, 30),
    instagramId: clampText(r.instagramId, 40),
    photoDataUrl,
    photoOn,
  };
}

/** Claude 응답에서 JSON 객체만 꺼내기 (코드펜스·잡설 제거) */
export function parseJsonLoose(text: string): unknown {
  if (!text) throw new Error('빈 응답');
  let t = text.trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('JSON을 찾을 수 없습니다');
  return JSON.parse(t.slice(start, end + 1));
}
