// 오래 쓴 회원일수록 제목이 같은 틀로 반복된다는 피드백 대응.
// 회원의 지난 제목에서 자주 쓴 틀을 찾아 이번 추천에서 빼고, 지난 제목과 너무 비슷한 후보를 뒤로 보낸다.

export interface TitleCandidate {
  title: string;
  style: string;
}

// 실제 장기 회원 제목 627개에서 반복이 많았던 틀
export const TITLE_HOOKS: { label: string; re: RegExp }[] = [
  { label: '아직도 ~하세요?', re: /아직도/ },
  { label: '~도 모르면서 / ~모르면', re: /모르면서|모르면/ },
  { label: '~경험 있으시죠 / ~분들 계시죠', re: /있으시죠|계시죠|있죠|있으신가요/ },
  { label: "'이것' / 이 한 가지", re: /이것|이 한 가지|이거 하나/ },
  { label: '~이유', re: /이유/ },
  { label: '후회', re: /후회/ },
  { label: '숫자 N가지', re: /\d+\s?가지/ },
  { label: '꼭 / 반드시 / 무조건', re: /꼭|반드시|무조건/ },
  { label: '오히려', re: /오히려/ },
  { label: '사실 / 진짜', re: /사실|진짜/ },
  { label: '자연스러운', re: /자연스러/ },
  { label: '~받고 나서 / ~하고 나서', re: /받고 나서|받고 며칠|하고 나서/ },
  { label: '이 글 읽어보세요', re: /이 글|읽어보|읽지 마세요/ },
  { label: '~따로 있었어요', re: /따로 있/ },
];

const COMMA_HOOK = '키워드 뒤에 쉼표(,)로 끊는 구조';

const compact = (text: string) => text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');

function startsWithKeywordComma(title: string, keyword: string) {
  const comma = title.search(/[,，]/);
  if (comma < 0 || comma > 30) return false;
  const head = compact(title.slice(0, comma));
  const kw = compact(keyword);
  return Boolean(kw) && head.includes(kw) && head.length <= kw.length + 6;
}

/** 제목에서 그 글의 키워드를 뺀다. "극사실적인눈썹"의 "사실"처럼 키워드 속 말을 틀로 세지 않기 위해서. */
export function stripKeyword(title: string, keyword: string) {
  const kw = keyword.trim();
  if (!kw) return title;
  const spaced = kw.split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
  return title.replace(new RegExp(spaced, 'g'), ' ').replace(/\s+/g, ' ').trim();
}

/**
 * 지난 제목(각 글의 키워드를 뺀 것)에서 자주 쓴 틀.
 * 3번 이상이면서 지난 제목의 12% 이상일 때만 센다.
 */
export function findOverusedHooks(pastTitles: string[], keyword = '') {
  if (pastTitles.length < 8) return [];
  const minCount = Math.max(3, Math.ceil(pastTitles.length * 0.12));
  const found = TITLE_HOOKS
    .map(hook => ({ label: hook.label, count: pastTitles.filter(t => hook.re.test(t)).length }))
    .filter(hook => hook.count >= minCount);
  // 키워드는 글마다 달라서, 쉼표 구조는 제목 앞부분이 짧고 쉼표로 끊기는지로 본다.
  // 키워드를 뺀 제목이 바로 쉼표로 시작하면 "키워드 , ..." 구조다.
  const commaCount = pastTitles.filter(t => {
    const comma = t.search(/[,，]/);
    return comma >= 0 && comma <= 6;
  }).length;
  if (keyword && commaCount >= Math.max(minCount, Math.ceil(pastTitles.length * 0.3))) {
    found.push({ label: COMMA_HOOK, count: commaCount });
  }
  return found.sort((a, b) => b.count - a.count);
}

function bigrams(text: string) {
  const grams = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const g = text.slice(i, i + 2);
    grams.set(g, (grams.get(g) || 0) + 1);
  }
  return grams;
}

/** 키워드를 뺀 나머지 문장끼리의 글자 두 개 단위 유사도 (0~1) */
export function titleSimilarity(a: string, b: string, keyword: string) {
  const kw = compact(keyword);
  const strip = (t: string) => {
    const c = compact(t);
    return kw ? c.split(kw).join('') : c;
  };
  const ga = bigrams(strip(a));
  const gb = bigrams(strip(b));
  const total = [...ga.values()].reduce((s, n) => s + n, 0) + [...gb.values()].reduce((s, n) => s + n, 0);
  if (!total) return 0;
  let shared = 0;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) || 0);
  return (2 * shared) / total;
}

/**
 * 자주 쓴 틀을 쓰거나 지난 제목과 너무 비슷한 후보를 뒤로 보낸다.
 * 깨끗한 후보가 minCount보다 적으면 덜 겹치는 순서로 채워서 고를 제목이 모자라지 않게 한다.
 */
export function pickDiverseTitles(
  candidates: TitleCandidate[],
  pastTitles: string[],
  keyword: string,
  minCount = 4,
) {
  const overused = findOverusedHooks(pastTitles, keyword);
  const scored = candidates.map((candidate, index) => {
    let penalty = 0;
    for (const hook of overused) {
      if (hook.label === COMMA_HOOK) {
        if (startsWithKeywordComma(candidate.title, keyword)) penalty++;
      } else if (TITLE_HOOKS.find(h => h.label === hook.label)?.re.test(stripKeyword(candidate.title, keyword))) {
        penalty++;
      }
    }
    const maxSimilarity = pastTitles.reduce((max, past) => Math.max(max, titleSimilarity(candidate.title, past, keyword)), 0);
    if (maxSimilarity >= 0.6) penalty += 2;
    return { candidate, index, penalty };
  });
  const clean = scored.filter(s => s.penalty === 0);
  if (clean.length >= minCount) return clean.map(s => s.candidate);
  const rest = scored.filter(s => s.penalty > 0).sort((a, b) => a.penalty - b.penalty || a.index - b.index);
  return [...clean, ...rest.slice(0, minCount - clean.length)]
    .sort((a, b) => a.index - b.index)
    .map(s => s.candidate);
}

/** 프롬프트에 넣을 안내문. 자주 쓴 틀이 없으면 빈 문자열 */
export function overusedHooksPrompt(pastTitles: string[], keyword: string) {
  const overused = findOverusedHooks(pastTitles, keyword);
  if (!overused.length) return '';
  return `## 이 원장님이 최근 제목에 너무 자주 쓴 표현 (이번 추천에서는 쓰지 마세요)
오래 쓴 원장님들이 "제목이 다 똑같다"고 느끼는 원인입니다. 아래 표현과 구조는 한 번도 쓰지 말고, 다른 질문과 다른 문장 구조로 만드세요.
${overused.map(h => `- ${h.label} (최근 제목 ${pastTitles.length}개 중 ${h.count}번)`).join('\n')}`;
}

// ── 제목 종류 돌려쓰기 ──────────────────────────────────────────
// 예전에는 매번 같은 7가지 종류(상식 파괴·손실 회피·숫자·자아 흠집·연예인·비교·공감)로만 만들어서
// 추천 화면을 열 때마다 비슷한 7개가 나왔다. 종류를 늘리고 매번 7가지를 무작위로 고른다.
// 예시 문장은 AI가 그대로 베끼므로 넣지 않고 방향만 준다.

interface TitleType {
  style: string;
  guide: string;
  reviewOk: boolean; // 고객 후기형 글에도 쓸 수 있는지
}

const TITLE_TYPES: TitleType[] = [
  { style: '상식 파괴형', guide: '사람들이 당연하다고 여기는 생각 하나를 정반대로 뒤집어 "왜?"를 만든다.', reviewOk: true },
  { style: '손실 회피형', guide: '모르고 넘어가면 손해 보는 지점 하나를 짚는다. 겁주기보다 구체적인 손해를 말한다.', reviewOk: true },
  { style: '숫자형', guide: '본문에서 실제로 설명할 항목 개수를 숫자로 쓴다(2~7). 경력·고객 수 같은 숫자는 지어내지 않는다.', reviewOk: true },
  { style: '가벼운 도발형', guide: '독자의 선택 습관을 가볍게 건드린다. "아직도", "~도 모르면서"는 쓰지 말고 다른 말로 만든다.', reviewOk: false },
  { style: '트렌드형', guide: '지금 유행하는 스타일·분위기와 키워드를 잇는다. 연예인 이름을 쓴다면 아래 목록에서 하나만, 메인 키워드 뒤에 쓴다.', reviewOk: true },
  { style: '비교형', guide: '독자가 실제로 고민하는 구체적인 선택지 두 개를 맞세운다(기법, 색, 모양, 시기 등).', reviewOk: true },
  { style: '공감형', guide: '독자가 겪었을 법한 장면 하나를 콕 집는다. "경험 있으시죠"처럼 흔한 끝말은 피한다.', reviewOk: false },
  { style: '질문 답변형', guide: '손님이 상담에서 실제로 할 법한 질문 한 문장을 그대로 제목으로 쓰고, 답이 있다는 걸 예고한다.', reviewOk: true },
  { style: '과정 공개형', guide: '상담·디자인·시술·마무리 중 한 단계를 골라, 그 단계에서 무엇을 하는지 보여준다.', reviewOk: true },
  { style: '오해 바로잡기형', guide: '이 시술에 대해 자주 듣는 말 하나를 짚고, 실제로는 어떤지 알려준다고 예고한다.', reviewOk: true },
  { style: '대상 콕 집기형', guide: '처음 받는 사람, 직장인, 남자, 수정이 필요한 사람처럼 특정 독자 한 부류를 부른다.', reviewOk: true },
  { style: '결과 장면형', guide: '받고 난 뒤 달라지는 일상 장면 하나를 3인칭으로 그린다. "~했어요" 같은 1인칭 경험담은 쓰지 않는다.', reviewOk: true },
  { style: '체크 질문형', guide: '상담 전에 독자가 직접 물어보거나 확인해 볼 질문을 제목으로 만든다.', reviewOk: true },
  { style: '기준 공개형', guide: '이 시술을 할 때 보는 판단 기준 하나를 3인칭으로 드러낸다("원장이 먼저 보는 것"). 1인칭은 쓰지 않는다.', reviewOk: false },
];

const REVIEW_TYPE: TitleType = { style: '방문 후기형', guide: '직접 다녀온 사람의 말투로, 받으면서 기억에 남은 점 하나를 담는다. "솔직히"는 쓰지 않는다.', reviewOk: true };

// 제목이 다룰 소재. 지금까지 "고르는 법·후회" 쪽으로만 몰렸다.
const COMMON_ANGLES = ['상담할 때', '시술 과정', '시술 직후 관리', '가격이 다른 이유', '처음 받기 전 준비', '나에게 맞는지 판단', '일상에서 달라지는 점'];

// 업종마다 실제로 고민하는 소재가 달라서 업종별로 나눈다 (반영구 소재가 속눈썹·네일에 섞이지 않게)
const CATEGORY_ANGLES: Record<string, string[]> = {
  'semi-permanent': ['디자인·모양 정하기', '색·톤 고르기', '유지 기간과 변화', '리터치·다시 받을 때', '수정·커버가 필요할 때'],
  eyelash: ['컬 모양·컬 정도 고르기', '내 속눈썹 길이·상태', '눈 모양에 맞는 컬', '유지 기간과 풀리는 과정', '다음 시술 주기', '손상·영양 걱정', '연장과 펌의 차이'],
  nail: ['디자인 고르기', '색 고르기', '유지 기간과 들뜸', '제거·교체할 때', '손톱 손상 걱정', '젤과 일반의 차이'],
  skin: ['피부 고민별 관리', '관리 주기', '관리 후 피부 변화', '집에서 하는 관리와의 차이', '피부 타입 확인'],
  hair: ['스타일 고르기', '색 고르기', '유지 기간과 변화', '손상 걱정', '얼굴형에 맞는 스타일'],
  waxing: ['부위별 차이', '통증 걱정', '다음 시술 주기', '피부 트러블 걱정', '면도와의 차이'],
  scalp: ['밀도·톤 정하기', '헤어라인 디자인', '유지 기간과 변화', '리터치·다시 받을 때', '탈모 단계별 차이'],
  makeup: ['얼굴형·피부톤에 맞는 메이크업', '행사별 분위기', '유지력', '사진에 나오는 모습'],
};

function anglesFor(category?: string) {
  const key = (category || '').trim();
  const specific = CATEGORY_ANGLES[key]
    ?? Object.entries({ '반영구': 'semi-permanent', '눈썹': 'semi-permanent', '속눈썹': 'eyelash', '네일': 'nail', '피부': 'skin', '헤어': 'hair', '왁싱': 'waxing', '두피': 'scalp', '메이크업': 'makeup' })
      .filter(([word]) => key.includes(word)).map(([, k]) => CATEGORY_ANGLES[k])[0];
  return [...COMMON_ANGLES, ...(specific ?? [])];
}

const CELEBRITIES_FOR_TITLES = '장원영, 수지, 아이유, 한소희, 제니, 김지원, 차은우, 송혜교, 전지현, 고윤정, 안유진, 카리나, 김수현, 변우석, 이효리';

function shuffle<T>(items: T[], rng: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** 매번 다른 7가지 제목 종류와 소재를 골라 프롬프트 문단과 JSON 예시를 만든다. */
export function buildTitleTypesPrompt(options: { keyword: string; isReviewStyle: boolean; month: number; category?: string; rng?: () => number }) {
  const rng = options.rng ?? Math.random;
  const pool = TITLE_TYPES.filter(t => !options.isReviewStyle || t.reviewOk);
  const picked = options.isReviewStyle
    ? [REVIEW_TYPE, ...shuffle(pool, rng).slice(0, 6)]
    : shuffle(pool, rng).slice(0, 7);
  const angles = shuffle(anglesFor(options.category), rng);
  const types = shuffle(picked, rng).map((type, i) => ({ ...type, angle: angles[i % angles.length] }));

  const sections = types.map((t, i) => {
    const celebOk = ['semi-permanent', 'makeup', 'hair'].includes((options.category || '').trim()) || /반영구|눈썹문신|메이크업|헤어/.test(options.category || '');
    const extra = t.style === '트렌드형' && !celebOk ? '\n- 연예인 이름은 쓰지 말고, 요즘 많이 찾는 분위기·스타일로 만드세요.' : t.style === '트렌드형' ? `\n- 쓸 수 있는 연예인: ${CELEBRITIES_FOR_TITLES} (키워드와 어울리는 사람만, 없으면 연예인 없이)` : '';
    const season = t.style === '계절형' ? `\n- 지금은 ${options.month}월입니다.` : '';
    return `### 제목 ${i + 1} — ${t.style} · 소재: ${t.angle}\n- ${t.guide}\n- 이 제목은 "${t.angle}"에 대한 내용으로 만드세요.${extra}${season}`;
  }).join('\n\n');

  const text = `## 핵심 규칙: 이번에는 아래 7가지 종류로 하나씩 만드세요 (종류와 소재는 매번 바뀝니다)
- 7개 제목은 문장 구조, 끝맺음, 독자에게 약속하는 답이 모두 달라야 합니다.
- 메인 키워드 "${options.keyword}"는 모든 제목의 앞쪽에 정확히 넣으세요.
- 같은 끝말("~합니다", "~이유", "~할까요?")을 두 제목 이상에서 쓰지 마세요.
- 키워드 바로 뒤에 쉼표(,)를 찍는 제목은 7개 중 2개까지만 만드세요.
- 제목은 띄어쓰기 포함 35자 안쪽으로 짧게 쓰세요.
- 이 업종("${options.category || '미정'}")·이 시술에 실제로 맞는 내용만 쓰세요. 다른 시술에서 쓰는 말(예: 속눈썹펌에 "색", "리터치", "디자인")을 끌어오지 마세요.
- 손님 말이나 경험담("~했다는 분들", "~들 이야기")은 지어내지 마세요.
- 확실하지 않은 효과나 주장("~일수록 더 잘 됩니다")은 쓰지 마세요.

${sections}`;

  const json = `{\n  "titles": [\n${types.map(t => `    {"title": "${t.style} 제목", "style": "${t.style}"}`).join(',\n')}\n  ]\n}`;
  return { text, json, styles: types.map(t => t.style) };
}
