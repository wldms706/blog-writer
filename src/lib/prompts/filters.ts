// 생성된 글 후처리 필터 모음

// 의료 용어 → 안전 표현 치환 맵 (네이버 비공개 방지)
const MEDICAL_TERM_REPLACEMENTS: [string, string][] = [
  // 복합어 (긴 패턴 우선)
  ['레이저 토닝', '광관리 토닝'],
  ['레이저 시술', '광관리'],
  ['레이저 관리', '광관리'],
  ['레이저 치료', '광관리'],
  ['리프팅 시술', '탄력관리'],
  ['리프팅 관리', '탄력관리'],
  ['필러 시술', '볼륨관리'],
  ['필러 주입', '볼륨관리'],
  ['보톡스 시술', '주름관리'],
  ['보톡스 주사', '주름관리'],
  ['피부과 전문의', '피부관리 전문가'],
  ['피부과 시술', '피부관리'],
  ['마취 크림', '진정크림'],
  ['마취크림', '진정크림'],
  ['마취 연고', '진정크림'],
  ['의료 행위', '미용 관리'],
  ['의료기기', '관리 기기'],
  // 단일어 (짧은 패턴)
  ['레이저', '광관리'],
  ['리프팅', '탄력관리'],
  ['필러', '볼륨관리'],
  ['보톡스', '주름관리'],
  ['보톨리눔', '주름관리'],
  ['피부과', '피부관리실'],
  ['의료진', '전문 관리사'],
  ['의료', '미용'],
  ['마취', '진정'],
  ['진료', '상담'],
  ['처방전', '추천 리스트'],
  ['처방', '추천'],
  ['환자', '고객'],
  ['치료', '관리'],
  ['진단', '피부 분석'],
];

export function filterMedicalTerms(text: string): string {
  let filtered = text;
  for (const [term, replacement] of MEDICAL_TERM_REPLACEMENTS) {
    while (filtered.includes(term)) {
      filtered = filtered.replace(term, replacement);
    }
  }
  return filtered;
}

// 뷰티 영어 → 한국어 치환 맵
const BEAUTY_ENGLISH_REPLACEMENTS: [RegExp, string][] = [
  [/\bSMP\b/gi, '두피문신'],
  [/\bscalp\s*micro\s*pigmentation\b/gi, '두피문신'],
  [/\bmicro\s*pigmentation\b/gi, '색소 시술'],
  [/\bmicroblading\b/gi, '눈썹문신'],
  [/\bsemi[\s-]*permanent\b/gi, '반영구'],
  [/\bpermanent\s*make\s*up\b/gi, '반영구 메이크업'],
  [/\bhairline\b/gi, '헤어라인'],
  [/\blash\s*lift\b/gi, '래쉬 리프트'],
  [/\blash\s*perm\b/gi, '속눈썹 펌'],
  [/\blash\s*curl\b/gi, '속눈썹 컬'],
  [/\blash\b/gi, '래쉬'],
  [/\bperm\b/gi, '펌'],
  [/\bcurl(ing)?\b/gi, '컬'],
  [/\blift\b/gi, '리프트'],
  [/\bwaxing\b/gi, '왁싱'],
  [/\bskin\s*care\b/gi, '피부관리'],
  [/\bcare\b/gi, '케어'],
  [/\bdesign\b/gi, '디자인'],
  [/\bart\s*make\s*up\b/gi, '아트메이크업'],
  [/\bmake\s*up\b/gi, '메이크업'],
  [/\bnail\s*art\b/gi, '네일아트'],
  [/\bnail\b/gi, '네일'],
  [/\bhair\b/gi, '헤어'],
  [/\bscalp\b/gi, '두피'],
  [/\bbrow\b/gi, '브로우'],
  [/\btip(s)?\b/gi, '팁'],
  [/\bbeauty\b/gi, '뷰티'],
  [/\bshop\b/gi, '샵'],
];

const PLATFORM_NAMES: [RegExp, string][] = [
  [/\binsta(?:gram)?\b/gi, '인스타'], [/\byou\s*tube\b/gi, '유튜브'], [/\bpinterest\b/gi, '핀터레스트'],
  [/\btik\s*tok\b/gi, '틱톡'], [/\bnaver\b/gi, '네이버'], [/\bkakao(?:talk)?\b/gi, '카카오톡'],
  [/\bfacebook\b/gi, '페이스북'], [/\bthreads\b/gi, '스레드'],
];
const KEEP_ENGLISH = new Set(['SNS', 'AS', 'LED', 'DM', 'PT', 'MTS', 'PDRN', 'BB', 'CC', 'UV', 'SPF', 'TV', 'PC']);

export function filterForeignWords(text: string): string {
  let filtered = text;
  for (const [pattern, replacement] of BEAUTY_ENGLISH_REPLACEMENTS) {
    filtered = filtered.replace(pattern, replacement);
  }
  filtered = filtered.replace(/[а-яА-ЯёЁ]+/g, '');
  filtered = filtered.replace(/\([a-zA-Z\s]+\)/g, '');
  // 자주 쓰는 서비스 이름은 한글로 바꾸고, 약어(SNS 등)는 남긴다. 그냥 지우면 "가끔 에서 본"처럼 문장이 빈다.
  for (const [pattern, replacement] of PLATFORM_NAMES) {
    filtered = filtered.replace(pattern, replacement);
  }
  filtered = filtered.replace(/(?<=[\uAC00-\uD7AF\s])[a-zA-Z]{2,}(?=[\uAC00-\uD7AF\s.,!?])/g,
    (word) => (KEEP_ENGLISH.has(word.toUpperCase()) ? word : ''));
  filtered = filtered.replace(/  +/g, ' ');
  return filtered;
}

export function filterListBullets(text: string, keepNumberedHeaders: boolean = false): string {
  return text
    .split('\n')
    .map((line) => {
      let filtered = line.replace(/^\s*[-·•※]\s+/, '');
      if (!keepNumberedHeaders) {
        filtered = filtered.replace(/^\s*\d+\.\s+/, '');
      }
      return filtered;
    })
    .join('\n');
}

export function filterFirstPerson(text: string): string {
  let filtered = text;
  filtered = filtered.replace(/저희는[^\S\r\n]*/g, '');
  filtered = filtered.replace(/저희[^\S\r\n]*쪽에서는[^\S\r\n]*/g, '');
  filtered = filtered.replace(/저희가[^\S\r\n]*/g, '');
  filtered = filtered.replace(/저희의[^\S\r\n]*/g, '');
  filtered = filtered.replace(/저희[^\S\r\n]*/g, '');
  filtered = filtered.replace(/제가[^\S\r\n]*/g, '');
  filtered = filtered.replace(/저는[^\S\r\n]*/g, '');
  filtered = filtered.replace(/우리[^\S\r\n]*샵/g, '');
  filtered = filtered.replace(/  +/g, ' ');
  return filtered;
}

// 금지 단어/표현 삭제 필터
const BANNED_WORDS_TO_REMOVE = [
  /만족스러운[^\S\r\n]*/g, /만족도가[^\S\r\n]*/g, /만족스러웠/g, /대만족/g,
  /감동받았/g, /감동을[^\S\r\n]*/g, /감동이/g, /감탄/g,
  /효능[^\S\r\n]*/g, /최초[^\S\r\n]*/g, /최저[^\S\r\n]*/g, /1위[^\S\r\n]*/g,
  /무료[^\S\r\n]*/g, /공짜[^\S\r\n]*/g, /저렴한[^\S\r\n]*곳/g, /신용[^\S\r\n]*/g, /가입[^\S\r\n]*/g,
];

const BANNED_SENTENCES = [
  /[^.!?\n]*예약하세요[^.!?\n]*[.!?]?[^\S\r\n]*/g,
  /[^.!?\n]*문의주세요[^.!?\n]*[.!?]?[^\S\r\n]*/g,
  /[^.!?\n]*방문해보세요[^.!?\n]*[.!?]?[^\S\r\n]*/g,
  /[^.!?\n]*상담받으세요[^.!?\n]*[.!?]?[^\S\r\n]*/g,
  /[^.!?\n]*찾아와주세요[^.!?\n]*[.!?]?[^\S\r\n]*/g,
];

const PROMO_WORD_REPLACEMENTS: [RegExp, string][] = [
  // 최상급·과장 표현은 문법이 깨지지 않게 "단어만 빼거나" 활용형별로 바꾼다.
  // (예전에는 "가장 먼저"→"꽤 먼저", "효과적이에요"→"도움이 되는이에요"처럼 문장이 깨졌다)
  [/완벽하게/g, '깔끔하게'], [/완벽한/g, '깔끔한'],
  [/최고의[^\S\r\n]*/g, '좋은 '], [/최고예요/g, '좋았어요'],
  [/최고입니다/g, '좋습니다'], [/최고였/g, '좋았'], [/최고로[^\S\r\n]*/g, ''],
  [/최고급/g, '고급'], [/최고[^\S\r\n]+/g, ''],
  [/최대의[^\S\r\n]*/g, ''], [/최대[^\S\r\n]+/g, ''],
  [/강추(?:해요|합니다|드려요|드립니다)/g, '좋아요'], [/강추[^\S\r\n]*/g, ''],
  [/대박(?:이에요|이예요|입니다)/g, '정말 좋아요'], [/대박이었/g, '정말 좋았'], [/대박[^\S\r\n]*/g, ''],
  [/(?<![가-힣])제일[^\S\r\n]+/g, ''], [/(?<![가-힣])가장[^\S\r\n]+/g, ''],
  [/(?<![가-힣])완전[^\S\r\n]+/g, '정말 '], [/엄청난/g, '큰'], [/엄청나게/g, '정말'], [/(?<![가-힣])엄청[^\S\r\n]+/g, ''],
  [/효과적으로/g, '잘'], [/효과적인/g, '도움이 되는'],
  [/효과적이에요/g, '도움이 돼요'], [/효과적이예요/g, '도움이 돼요'], [/효과적입니다/g, '도움이 됩니다'],
  [/효과적이었/g, '도움이 됐'], [/효과적일/g, '도움이 될'], [/효과적이라고/g, '도움이 된다고'],
  [/효과적이라서/g, '도움이 돼서'], [/효과적이라/g, '도움이 돼서'], [/효과적이고/g, '도움이 되고'],
  [/효과적이지/g, '도움이 되지'], [/효과적이다/g, '도움이 된다'], [/효과적/g, '도움이 되는'],
  [/역효과/g, '반대 결과'], [/효과가/g, '변화가'], [/효과를/g, '변화를'], [/효과/g, '변화'],
  [/추천드립니다/g, '좋습니다'], [/추천합니다/g, '좋습니다'],
  [/추천해요/g, '좋아요'],
];

export function filterBannedWords(text: string): string {
  let filtered = text;
  // 캐릭터 비유를 중립적인 표현으로 바꾸되 문단 구분은 보존합니다.
  filtered = filtered.replace(/짱구[^\S\r\n]*(?:같은|같은 듯한)/g, '부자연스러운');
  filtered = filtered.replace(/짱구(?:처럼|같이)/g, '부자연스럽게');
  filtered = filtered.replace(/짱구[^\S\r\n]*눈썹/g, '과하게 진한 눈썹');
  filtered = filtered.replace(/짱구/g, '부자연스러운 모습');
  filtered = filtered.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu, '');
  for (const pattern of BANNED_WORDS_TO_REMOVE) {
    filtered = filtered.replace(pattern, '');
  }
  for (const pattern of BANNED_SENTENCES) {
    filtered = filtered.replace(pattern, '');
  }
  for (const [pattern, replacement] of PROMO_WORD_REPLACEMENTS) {
    filtered = filtered.replace(pattern, replacement);
  }
  filtered = filtered.replace(/  +/g, ' ');
  return filtered;
}


// 제목 추천에 쓰는 연예인 목록. 본문에서 연예인 이름이 메인 키워드보다 많으면
// 네이버가 글을 연예인 글로 분류해 메인 키워드 노출이 떨어진다.
export const CELEBRITY_NAMES = [
  '장원영', '배수지', '수지', '아이유', '한소희', '제니', '김지원', '차은우', '송혜교', '전지현',
  '고윤정', '안유진', '카리나', '윈터', '해린', '민지', '다니엘', '뷔', '정국', '김수현',
  '변우석', '선우은숙', '이효리', '박보검', '정해인', '송강', '이도현', '김혜윤',
];

const hasBatchim = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};

/**
 * 제목에 나온 연예인 이름을 본문에서 메인 키워드 횟수 ÷ 1.5 이하로 줄인다.
 * 제목의 이름은 그대로 두고, 본문 앞쪽부터 허용 횟수만큼 남긴 뒤 나머지를 바꾼다.
 */
export function limitCelebrityMentions(text: string, keyword: string): string {
  const [titleLine = '', ...rest] = text.split('\n');
  const compactKeyword = keyword.replace(/\s+/g, '');
  if (!compactKeyword) return text;
  const names = CELEBRITY_NAMES
    .filter(name => titleLine.includes(name) && !compactKeyword.includes(name))
    // 배수지와 수지처럼 겹치는 이름은 긴 이름만 센다.
    .filter((name, _, all) => !all.some(other => other !== name && other.includes(name)));
  if (!names.length) return text;

  let body = rest.join('\n');
  const mainCount = text.replace(/[ \t]+/g, '').split(compactKeyword).length - 1;
  for (const name of names) {
    const total = text.split(name).length - 1;
    const allowed = Math.max(1, Math.floor(mainCount / 1.5));
    if (total <= allowed) continue;
    let keepInBody = Math.max(0, allowed - (titleLine.split(name).length - 1));
    const josaRe = new RegExp(`${name}(\\s?(?:스타일|눈썹|사진|얘기|이야기|헤어라인|느낌|레퍼런스)|처럼|${hasBatchim(name) ? '(?:은|이|을|과|의|도|만)' : '(?:는|가|를|와|의|도|만)'})?`, 'g');
    body = body.replace(josaRe, (match, tail: string | undefined) => {
      if (keepInBody > 0) { keepInBody--; return match; }
      if (!tail) return '그분';
      const t = tail.trim();
      if (/^(스타일|눈썹|사진|얘기|이야기|헤어라인|느낌|레퍼런스)$/.test(t)) return t === '스타일' ? '이 스타일' : `그 ${t}`;
      if (t === '처럼') return '그 스타일처럼';
      const map: Record<string, string> = { 은: '은', 는: '은', 이: '이', 가: '이', 을: '을', 를: '을', 과: '과', 와: '과', 의: '의', 도: '도', 만: '만' };
      return `그분${map[t] ?? t}`;
    });
  }
  return [titleLine, body].join('\n');
}

// ── 본문 키워드 횟수 제한 ─────────────────────────────────────────
// 제목은 빼고 본문에 메인 키워드(지역+시술명, 띄어 쓴 변형 포함)가 maxCount번만 남게 한다.
// 넘치면 첫 번째·마지막·가운데를 남기고 나머지는 지역을 뺀 시술명으로 바꾼다.
const DETAIL_STARTS = ['남자', '여자', '자연', '속눈썹', '눈썹', '아이라인', '입술', '헤어라인', '두피', '반영구', '네일', '젤', '패디', '피부', '여드름', '모공', '헤어', '머리', '염색', '탈색', '왁싱', '브라질리언', '메이크업', '콤보', '엠보', '래쉬', 'SMP', '탈모', '문신', '펌'];

export function splitKeywordRegion(keyword: string): { region: string; detail: string } {
  const compact = keyword.replace(/\s+/g, '');
  let idx = -1;
  for (const word of DETAIL_STARTS) {
    const i = compact.indexOf(word, 2);
    if (i >= 2 && (idx === -1 || i < idx)) idx = i;
  }
  if (idx === -1) idx = Math.min(2, compact.length);
  return { region: compact.slice(0, idx), detail: compact.slice(idx) };
}

const escapeChars = (s: string) => [...s].map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');

export function limitKeywordMentions(text: string, keyword: string, maxCount = 3): string {
  const { region, detail } = splitKeywordRegion(keyword);
  if (!region || !detail) return text;
  const newline = text.indexOf('\n');
  if (newline === -1) return text;
  const title = text.slice(0, newline);
  const body = text.slice(newline);
  const pattern = new RegExp(`${escapeChars(region)}(?:\\s*(?:에서|의))?\\s*${escapeChars(detail)}`, 'g');
  const matches = [...body.matchAll(pattern)];
  if (matches.length <= maxCount) return text;
  const keep = new Set<number>([0, matches.length - 1]);
  const middle = Math.floor((matches.length - 1) / 2);
  for (let offset = 0; keep.size < maxCount && offset < matches.length; offset++) {
    for (const i of [middle - offset, middle + offset]) if (i > 0 && i < matches.length - 1 && keep.size < maxCount) keep.add(i);
  }
  let i = -1;
  return title + body.replace(pattern, (m) => (++i, keep.has(i) ? m : detail));
}
