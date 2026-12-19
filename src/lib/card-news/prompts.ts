import type { CardNewsDeck, CardNewsInput, CardNewsSlide } from './types';
import { normalizeDeck } from './validate';

export function sanitizeInput(input: unknown, max = 300): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[{}[\]`]/g, '')
    .replace(/\r?\n/g, ' ')
    .slice(0, max)
    .trim();
}

const LAYOUT_HINTS: Record<string, string> = {
  editorial: '감성 카드형: 따뜻하고 여유 있는 문장, 짧은 감성 헤드라인 + 설명 카드',
  clean: '깔끔 정보/리스트형: bullets(번호 리스트) 3개를 중심으로 또렷하게 정리된 정보 문장',
  impact: '임팩트 강조형: 짧고 단호한 큰 헤드라인, 강한 한 방 문장',
};

const MOOD_HINTS: Record<string, string> = {
  serif: '고운 세리프 톤 — 차분하고 고급스러운 말투',
  modern: '깔끔 모던 톤 — 군더더기 없는 정돈된 말투',
  bold: '굵은 임팩트 톤 — 자신감 있고 직설적인 말투',
};

export function buildCardNewsPrompt(input: CardNewsInput): string {
  const count = Math.min(8, Math.max(5, Math.round(Number(input.slideCount) || 6)));
  const shop = sanitizeInput(input.shopName, 40) || '뷰티샵';
  const topic = sanitizeInput(input.topic, 80);
  const pain = sanitizeInput(input.painPoint, 200);
  const highlight = sanitizeInput(input.highlight, 200);
  const offer = sanitizeInput(input.offerDetail, 120);
  const cta = sanitizeInput(input.cta, 40);

  return `당신은 뷰티샵 원장님의 인스타그램 카드뉴스 문구를 쓰는 전문 카피라이터입니다.
아래 정보로 인스타그램 카드뉴스(4:5 세로형, ${count}장)의 슬라이드 문구를 만드세요.

[샵 정보]
- 샵 이름: ${shop}
- 홍보할 상품/시술/주제: ${topic || '(입력 없음 — 샵의 대표 관리로 자연스럽게 작성)'}
${pain ? `- 고객의 고민/망설임: ${pain}` : ''}
${highlight ? `- 강조할 포인트/차별점: ${highlight}` : ''}
${offer ? `- 가격·상품 정보: ${offer}` : ''}
${cta ? `- 예약/CTA: ${cta}` : ''}
- 레이아웃 톤: ${LAYOUT_HINTS[input.layout || 'editorial']}
- 문체: ${MOOD_HINTS[input.mood || 'serif']}

[작성 규칙]
1. 슬라이드 순서는 cover → pain(고민 공감) → fact(사실/반전) → method(샵의 방식) → proof(자신 있는 결과) → content(선택) → cta. 슬라이드 수는 정확히 ${count}장.
2. headline은 줄바꿈(\\n)으로 2줄 이내, 각 줄 16자 이내로 짧고 강하게. 손님 머릿속 말투로 첫 줄을 시작.
3. body는 3줄 이내, 각 줄 26자 이내. bullets는 최대 3개, 각 22자 이내 (clean 레이아웃에서 번호 리스트로 표시됨).
4. 의료·보장 표현 금지: 필러·보톡스·레이저·리프팅 같은 의료 용어와 "무조건", "100%", "부작용 없음" 같은 보장 표현을 쓰지 마세요. 경험과 관리 표현으로 바꿔 쓰세요.
5. 가격은 위 [샵 정보]에 있는 경우에만 그대로 사용하고, 없으면 지어내지 마세요.
6. CTA는 마지막 슬라이드에 하나만. cta 값이 있으면 그 문구를, 없으면 "DM 예약" 등 하나를 제안.
7. cover에는 badge(예: "${offer || '예약 상담'}"), accent(영문 세리프 액센트 1~2단어 영문, 예: "Brow Note")를 넣으세요.
8. 각 슬라이드 kicker는 짧은 라벨(예: "고민", "사실", "진행", "후기", "예약")입니다.

[출력 형식 — JSON 객체만, 설명/코드펜스 없이]
{
  "series_title": "시리즈 제목",
  "english_accent": "Beauty Note",
  "slides": [
    { "role": "cover", "kicker": "…", "headline": "…\\n…", "body": "…", "badge": "…", "accent": "Brow Note" },
    { "role": "pain", "kicker": "고민", "headline": "…", "body": "…", "bullets": ["…", "…", "…"] },
    { "role": "fact", "kicker": "사실", "headline": "…", "body": "…" },
    { "role": "method", "kicker": "진행", "headline": "…", "body": "…", "bullets": ["…", "…", "…"] },
    { "role": "proof", "kicker": "후기", "headline": "…", "body": "…" },
    { "role": "cta", "kicker": "예약", "headline": "…", "body": "…", "cta": "${cta || 'DM 예약'}" }
  ]
}`;
}

function splitBullets(raw?: string): string[] | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(/[\n,·/]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  return parts.length >= 2 ? parts : undefined;
}

/** ANTHROPIC_API_KEY 가 없거나 데모 모드일 때 쓰는 샘플 덱 */
export function buildDemoDeck(input: CardNewsInput): CardNewsDeck {
  const shop = sanitizeInput(input.shopName, 20) || '우리 샵';
  const topic = sanitizeInput(input.topic, 26) || '대표 관리';
  const painBullets = splitBullets(input.painPoint) || ['하고 나서 어색할까 봐', '처음이라 뭐가 맞는지 막막', '오래 유지될지 걱정돼서'];
  const highlight = sanitizeInput(input.highlight, 22);
  const offer = sanitizeInput(input.offerDetail, 20);
  const cta = sanitizeInput(input.cta, 16) || 'DM 예약';
  const count = Math.min(8, Math.max(5, Math.round(Number(input.slideCount) || 6)));

  const cover: CardNewsSlide = {
    role: 'cover',
    kicker: '대표 관리',
    headline: `${topic},\n망설이셨나요?`,
    body: `${shop}에서 가장 많이 찾는 관리`,
    badge: offer || '상담 환영',
    accent: 'Beauty Note',
  };
  const pain: CardNewsSlide = {
    role: 'pain',
    kicker: '고민',
    headline: '이런 순간\n있으셨죠?',
    body: '마음먹었던 날은\n또 미뤄지고 있진 않나요',
    bullets: painBullets,
  };
  const fact: CardNewsSlide = {
    role: 'fact',
    kicker: '사실',
    headline: '꾸준함보다\n기준이 먼저예요',
    body: '얼굴 전체를 바꾸기보다\n내게 맞는 기준 하나가\n만족도를 바꿉니다',
  };
  const method: CardNewsSlide = {
    role: 'method',
    kicker: '진행',
    headline: `${shop}의\n관리 순서`,
    bullets: [
      '상담으로 얼굴형과 선호 스타일 확인',
      '상태에 맞춰 자연스럽게 설계',
      highlight || '사후 케어까지 꼼꼼하게',
    ],
  };
  const proof: CardNewsSlide = {
    role: 'proof',
    kicker: '후기',
    headline: '결과는\n재방문이 말해줍니다',
    body: '관리 후 거울을 보며\n가장 많이 듣는 말은\n“자연스러워서 좋아요”',
  };
  const extra: CardNewsSlide = {
    role: 'content',
    kicker: 'FAQ',
    headline: '자주 묻는\n질문',
    bullets: ['처음이어도 괜찮나요? 네, 상담부터', '유지 기간은 사람마다 달라요', '예약은 메시지로 간편하게'],
  };
  const ctaSlide: CardNewsSlide = {
    role: 'cta',
    kicker: '예약',
    headline: '오늘 용기 내서\n문의해 보세요',
    body: offer ? (offer.includes(topic) ? offer : `${topic} · ${offer}`) : `${topic} 상담은 언제든 환영합니다`,
    cta,
    badge: shop,
  };

  const middle = [pain, fact, method, proof];
  let slides: CardNewsSlide[];
  if (count <= 5) {
    slides = [cover, pain, method, proof, ctaSlide];
  } else {
    slides = [cover, ...middle, ...(count >= 7 ? [extra] : []), ...(count >= 8 ? [extra] : []), ctaSlide].slice(0, count);
    if (slides[slides.length - 1]?.role !== 'cta') slides.push(ctaSlide);
    slides = slides.slice(0, count);
    slides[slides.length - 1] = ctaSlide;
  }

  return normalizeDeck({
    seriesTitle: `${topic} — ${shop}`,
    englishAccent: 'Beauty Note',
    slides,
  });
}
