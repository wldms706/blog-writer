import type {
  CardNewsDesign,
  CardNewsPalette,
  ColorPresetId,
  FontMood,
  LayoutSkeleton,
} from './types';

export interface ColorPreset {
  id: ColorPresetId;
  name: string;
  description: string;
  bg: string;
  card: string;
  accent: string;
  accentSoft: string;
  text: string;
  subText: string;
  muted: string;
  line: string;
  onAccent: string;
}

export const COLOR_PRESETS: Record<ColorPresetId, ColorPreset> = {
  terracotta: {
    id: 'terracotta',
    name: '테라코타',
    description: '따뜻한 페이퍼 + 점토빛 포인트',
    bg: '#F6EEE5',
    card: '#FFFBF5',
    accent: '#C0693C',
    accentSoft: '#EEDBC9',
    text: '#2B2019',
    subText: '#5C4A3D',
    muted: '#9A8574',
    line: '#E6D5C3',
    onAccent: '#FFF9F2',
  },
  cherry: {
    id: 'cherry',
    name: '체리',
    description: '맑은 크림 + 체리 레드 포인트',
    bg: '#FBF2F0',
    card: '#FFFFFF',
    accent: '#B41E3F',
    accentSoft: '#F6DBDF',
    text: '#2A171B',
    subText: '#63474D',
    muted: '#A2848A',
    line: '#EFD6D9',
    onAccent: '#FFF7F8',
  },
  modern_black: {
    id: 'modern_black',
    name: '모던 블랙',
    description: '화이트 + 블랙 모노톤',
    bg: '#F6F6F3',
    card: '#FFFFFF',
    accent: '#111111',
    accentSoft: '#E7E7E2',
    text: '#111111',
    subText: '#444444',
    muted: '#8C8C8C',
    line: '#E2E2DD',
    onAccent: '#FFFFFF',
  },
  cream_beige: {
    id: 'cream_beige',
    name: '크림 베이지',
    description: '부드러운 베이지 + 골드빛 포인트',
    bg: '#EFE6D6',
    card: '#FAF5EA',
    accent: '#8E6A2F',
    accentSoft: '#E1D2B5',
    text: '#2F2618',
    subText: '#5D4F3A',
    muted: '#99896F',
    line: '#DECFB4',
    onAccent: '#FFFBF1',
  },
};

export interface LayoutOption {
  id: LayoutSkeleton;
  name: string;
  description: string;
}

export const LAYOUT_OPTIONS: LayoutOption[] = [
  {
    id: 'editorial',
    name: '감성 커버+카드형',
    description: '세리프 영문 액센트 + 둥근 콘텐츠 카드',
  },
  { id: 'clean', name: '깔끔 정보/리스트형', description: '번호 리스트와 구분선 중심의 정보형' },
  { id: 'impact', name: '임팩트 강조형', description: '큰 글씨와 풀컬러 포인트로 강하게' },
];

export interface MoodOption {
  id: FontMood;
  name: string;
  description: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { id: 'serif', name: '감성 세리프', description: '고운바탕 제목 + 프리텐다드 본문' },
  { id: 'modern', name: '깔끔 모던', description: '프리텐다드 세미볼드 제목' },
  { id: 'bold', name: '굵은 임팩트', description: '프리텐다드 엑스트라볼드/블랙 제목' },
];

// ---------- 색 계산 유틸 ----------

export function normalizeHex(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const v = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex, '#000000').slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

/** amount: -1(검정) ~ 1(흰색) */
export function mix(hex: string, target: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const t = luminance(target) > 0.5 ? 255 : 0;
  const a = Math.max(0, Math.min(1, amount));
  return rgbToHex(r + (t - r) * a, g + (t - g) * a, b + (t - b) * a);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.35;
}

export function contrastText(hex: string): string {
  return luminance(hex) < 0.42 ? '#FFFFFF' : '#1A1A1A';
}

export function resolvePalette(design: Pick<CardNewsDesign, 'preset' | 'customBg' | 'customAccent'>): CardNewsPalette {
  if (design.preset !== 'custom' && COLOR_PRESETS[design.preset as ColorPresetId]) {
    const p = COLOR_PRESETS[design.preset as ColorPresetId];
    return { ...p, dark: isDarkColor(p.bg) };
  }
  // 커스텀: 배경/포인트 색에서 나머지 색을 파생
  const bg = normalizeHex(design.customBg, '#F6EEE5');
  const accent = normalizeHex(design.customAccent, '#C0693C');
  const dark = isDarkColor(bg);
  const text = dark ? '#F7F4EF' : '#1E1A17';
  const card = dark ? mix(bg, '#FFFFFF', 0.09) : mix(bg, '#FFFFFF', 0.72);
  const accentSoft = dark ? mix(bg, accent, 0.3) : mix(bg, accent, 0.16);
  const subText = dark ? mix(text, bg, 0.25) : mix(text, bg, 0.28);
  const muted = dark ? mix(text, bg, 0.48) : mix(text, bg, 0.52);
  const line = dark ? mix(bg, '#FFFFFF', 0.14) : mix(bg, '#000000', 0.1);
  return {
    bg,
    card,
    accent,
    accentSoft,
    text,
    subText,
    muted,
    line,
    onAccent: contrastText(accent),
    dark,
  };
}

export function normalizeHandle(handle: string | undefined | null): string {
  const raw = (handle || '').trim().replace(/\s+/g, '');
  if (!raw) return '';
  const withoutAt = raw.replace(/^@+/, '');
  return withoutAt ? `@${withoutAt}` : '';
}

export function headlineFont(mood: FontMood): { family: string; weight: number } {
  if (mood === 'serif') return { family: 'Gowun Batang', weight: 700 };
  if (mood === 'bold') return { family: 'Pretendard', weight: 900 };
  return { family: 'Pretendard', weight: 700 };
}

export function headlineWeight(mood: FontMood, delta = 0): number {
  const base = headlineFont(mood).weight;
  const allowed = [400, 600, 700, 800, 900];
  const idx = allowed.indexOf(base);
  return allowed[Math.max(0, Math.min(allowed.length - 1, idx + delta))];
}
