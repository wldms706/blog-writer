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
