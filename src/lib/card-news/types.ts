// 카드뉴스 생성기 — 공용 타입

export type LayoutSkeleton = 'editorial' | 'clean' | 'impact';
export type FontMood = 'serif' | 'modern' | 'bold';
export type ColorPresetId = 'terracotta' | 'cherry' | 'modern_black' | 'cream_beige';
export type SlideRole = 'cover' | 'pain' | 'fact' | 'method' | 'proof' | 'content' | 'cta';

export interface CardNewsSlide {
  role: SlideRole;
  /** 작게 표시되는 라벨 (예: "자연눈썹 콤보") */
  kicker?: string;
  /** 메인 헤드라인. 줄바꿈(\n)으로 2줄까지 권장 */
  headline: string;
  /** 본문 카드 안에 들어가는 설명 (2~3줄 권장) */
  body?: string;
  /** 리스트형 슬라이드용 항목 (최대 4개) */
  bullets?: string[];
  /** 커버/CTA에 표시되는 뱃지 (예: "8주 완성") */
  badge?: string;
  /** CTA 슬라이드 버튼 문구 (예: "네이버 예약") */
  cta?: string;
  /** 세리프 영문 액센트 (예: "Brow Note") */
  accent?: string;
}

export interface CardNewsDeck {
  seriesTitle: string;
  /** 세리프 영문 액센트 기본값 (예: "Beauty Note") */
  englishAccent?: string;
  slides: CardNewsSlide[];
}

export interface CardNewsDesign {
  layout: LayoutSkeleton;
  preset: ColorPresetId | 'custom';
  mood: FontMood;
  /** 커스텀 배경색 (preset === 'custom'일 때) */
  customBg?: string;
  /** 커스텀 포인트색 (preset === 'custom'일 때) */
  customAccent?: string;
  shopName: string;
  /** 인스타 아이디 (@ 제외 또는 포함 모두 허용) */
  instagramId: string;
  /** 커버 사진 (data:image/...;base64,...) */
  photoDataUrl?: string | null;
  /** 사진 표시 위치: cover(기본) | all | none */
  photoOn?: 'cover' | 'all' | 'none';
}

export interface CardNewsPalette {
  bg: string;
  card: string;
  accent: string;
  accentSoft: string;
  text: string;
  subText: string;
  muted: string;
  line: string;
  onAccent: string;
  dark: boolean;
}

export const CARD_NEWS_WIDTH = 1080;
export const CARD_NEWS_HEIGHT = 1350;

export interface CardNewsInput {
  shopName: string;
  instagramId?: string;
  /** 홍보할 상품·시술·주제 */
  topic: string;
  /** 고객의 고민 / 망설이는 이유 (선택) */
  painPoint?: string;
  /** 강조할 포인트·차별점 (선택) */
  highlight?: string;
  /** 가격 등 상품 정보 (선택) */
  offerDetail?: string;
  /** 예약 방법 / CTA (선택) */
  cta?: string;
  /** 슬라이드 장수 (5~8, 기본 6) */
  slideCount?: number;
  /** 레이아웃/무드 (프롬프트 톤에 반영) */
  layout?: LayoutSkeleton;
  mood?: FontMood;
  /** 강제 데모 모드 */
  demo?: boolean;
}
