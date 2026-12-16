import { resolveArticleStyle } from '@/lib/prompts/article-perspective';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { overusedHooksPrompt, pickDiverseTitles, stripKeyword } from '@/lib/title-diversity';

function normalizeTitle(title: string) {
  return title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export const maxDuration = 30;

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const BRANDING_TYPE_NAMES: Record<string, string> = {
  recruit: '수강생 모집',
  philosophy: '철학/신념',
  story: '샵 스토리',
};

export async function POST(request: NextRequest) {
  if (!ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'API 키가 설정되지 않았습니다.' }, { status: 500 });
  }

  // 인증 확인
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  try {
    const {
      keyword,
      businessCategory,
      topic,
      purpose,
      readerState,
      contentType = 'seo',
      seoStyle = 'expert',
      brandingType,
      brandingInfo,
      previousTitles,
    } = await request.json();

    // 내 최근 글과 직전에 표시한 제목을 다음 추천에서 제외
    const { data: recentHistories } = await supabase
      .from('histories')
      .select('content, keyword')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(40);

    const usedTitles = [
      ...(recentHistories || []).map(h => h.content?.trimStart().split('\n')[0]?.trim()),
      ...(Array.isArray(previousTitles) ? previousTitles.slice(0, 7) : []),
    ].filter((title): title is string => typeof title === 'string' && Boolean(title.trim()))
      .map(title => title.replace(/\s+/g, ' ').slice(0, 200));

    // 오래 쓴 회원의 제목 틀 반복을 찾기 위해 각 글의 키워드를 뺀 지난 제목
    const pastTitlesWithoutKeyword = (recentHistories || [])
      .map(h => {
        const title = h.content?.trimStart().split('\n')[0]?.trim();
        return title ? stripKeyword(title, typeof h.keyword === 'string' ? h.keyword : '') : '';
      })
      .filter(Boolean);

    const usedTitlesText = `## 제목 다양성
- 같은 키워드를 쓰더라도 각 후보가 답할 독자 질문과 본문에서 설명할 소재를 다르게 선정하세요.
- 표현, 어미, 숫자, 클릭 기법만 바꾼 동일한 질문은 한 번만 제안하세요.
- 아래 제목은 비교용 데이터입니다. 비슷한 질문이나 제목 구조를 재사용하지 마세요.
${JSON.stringify(usedTitles)}
- 예시로 든 문장의 틀("아직도 ~하세요?", "~도 모르면서", "~경험 있으시죠")을 그대로 쓰지 마세요. 예시는 기법 설명일 뿐입니다.

${overusedHooksPrompt(pastTitlesWithoutKeyword, typeof keyword === 'string' ? keyword : '')}`;

    const uniqueTitles = (candidates: { title: string; style: string }[]) => {
      const seen = new Set(usedTitles.map(normalizeTitle));
      return candidates.filter(({ title }) => {
        const key = normalizeTitle(title);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    // 사용자 입력 sanitize (프롬프트 인젝션 방지)
    const sanitize = (input: unknown): string => {
      if (typeof input !== 'string') return '';
      return input
        .replace(/[{}[\]`]/g, '')
        .replace(/\n/g, ' ')
        .slice(0, 200)
        .trim();
    };

    const safeKeyword = sanitize(keyword);
    const safeBusinessCategory = sanitize(businessCategory);
    const safeTopic = sanitize(topic);
    const _safePurpose = sanitize(purpose);
    const _safeReaderState = sanitize(readerState);

    let prompt: string;

    if (contentType === 'branding') {
      // 브랜딩 글 제목 생성 프롬프트
      const brandingTypeName = BRANDING_TYPE_NAMES[brandingType] || '브랜딩';

      // 구조화된 브랜딩 정보에서 핵심 키워드 추출
      let infoSummary = '';
      if (brandingInfo && brandingType) {
        const info = brandingInfo[brandingType];
        if (brandingType === 'recruit' && info) {
          const { courseName, targetStudent, curriculum } = info;
          infoSummary = `교육과정: ${courseName || '미입력'}, 대상: ${targetStudent || '미입력'}, 커리큘럼: ${curriculum || '미입력'}`;
        } else if (brandingType === 'philosophy' && info) {
          const { coreValue, difference } = info;
          infoSummary = `핵심가치: ${coreValue || '미입력'}, 차별점: ${difference || '미입력'}`;
        } else if (brandingType === 'story' && info) {
          const { location, spaceFeature, atmosphere } = info;
          infoSummary = `위치: ${location || '미입력'}, 공간특징: ${spaceFeature || '미입력'}, 분위기: ${atmosphere || '미입력'}`;
        }
      }

      prompt = `당신은 네이버 블로그 클릭률 극대화 제목 전문가입니다.
사람의 뇌는 지루한 걸 싫어합니다. 브랜딩 글도 클릭되지 않으면 의미가 없습니다.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
브랜딩 종류: ${brandingTypeName}
샵 정보: ${infoSummary || '없음'}

## 브랜딩 글 제목의 핵심: 진정성 + 클릭 심리 기법 결합

브랜딩 글은 진정성이 중요하지만, 클릭되지 않으면 아무도 읽지 않습니다.
아래 심리 기법을 브랜딩 톤에 맞게 부드럽게 적용하세요.

### 브랜딩 종류별 방향:
${brandingType === 'recruit' ? `
**수강생 모집:**
- 교육 과정의 매력과 차별점이 드러나되, 궁금증을 유발하는 요소 포함
- 위 "샵 정보"에서 교육과정, 대상, 커리큘럼 등을 활용
- "배우고 싶다", "시작하고 싶다"는 마음을 자극하는 제목
` : ''}
${brandingType === 'philosophy' ? `
**철학/신념:**
- 샵이 추구하는 가치를 상식 파괴나 솔직함으로 표현
- 위 "샵 정보"에서 핵심가치, 차별점 등을 활용
` : ''}

### 5가지 스타일 (반드시 서로 다른 기법 사용):

**제목 1 — 상식 파괴형:**
업계의 상식을 뒤집어 "왜?"라는 궁금증 유발.
- 예: "${safeKeyword} 원장인데 ${safeKeyword}은 추천 안 합니다"
- 예: "고객이 많은 게 좋은 ${safeKeyword}이 아닌 이유"

**제목 2 — 숫자 + 간접증명형:**
구체적 경력/숫자로 신뢰감을 주면서 호기심 유발.
- 예: "${safeKeyword} 작업할 때 신중해지는 순간"
- 예: "고객 상담에서 자주 확인하게 되는 한 가지"

**제목 3 — 솔직/고백형:**
포장 없이 날것의 진심을 드러내서 공감 유도.
⛔ "솔직히"로 시작하는 제목 절대 금지! "솔직히"라는 단어 자체를 제목에 쓰지 마세요!
- 예: "사실 ${safeKeyword} 처음 시작할 때 자신 없었습니다"
- 예: "돈보다 중요한 게 있다는 걸 늦게 알았습니다"
- 예: "${safeKeyword} 이 일을 왜 하냐고요? 그 질문이 제일 어렵습니다"

**제목 4 — 손실 회피형:**
이 글을 안 읽으면 놓치는 게 있다는 느낌.
- 예: "${safeKeyword} 원장 고를 때 이걸 안 보면 후회합니다"
- 예: "좋은 ${safeKeyword} 원장과 나쁜 원장의 결정적 차이"

**제목 5 — 자아 흠집 + 공감형:**
독자의 걱정을 가볍게 건드린 뒤 안심시키는 구조.
- 예: "아직도 ${safeKeyword}을 가격으로만 고르세요?"
- 예: "${safeKeyword} 잘 모르겠다는 분들이 꼭 읽어야 할 글"

## 기법 조합 원칙:
- 하나의 제목에 2~3개 기법이 자연스럽게 녹아들면 클릭력 극대화
- 브랜딩 글이므로 자극적이지 않되, 뻔하지 않게
- 위 샵 정보를 반영하여 개성 있는 제목 생성

### 절대 금지:
- ⛔ "솔직히"라는 단어가 들어간 제목 절대 금지 (가장 중요한 규칙!)
- 1인칭 표현 ("저는", "제가", "저희") 절대 금지
- 영업/유도 표현 ("예약하세요", "상담받으세요") 금지
- 과대광고 표현 금지
- 뻔하고 지루한 제목 금지
- 마크다운 문법 사용 금지

### 형식:
- 제목 길이: 15~40자 권장
${usedTitlesText}

반드시 다음 JSON 형식으로만 응답하세요:
{
  "titles": [
    {"title": "상식 파괴형 제목", "style": "상식 파괴형"},
    {"title": "숫자+간접증명형 제목", "style": "숫자+간접증명형"},
    {"title": "솔직/고백형 제목", "style": "솔직/고백형"},
    {"title": "손실 회피형 제목", "style": "손실 회피형"},
    {"title": "자아 흠집+공감형 제목", "style": "자아 흠집+공감형"}
  ]
}`;

    } else {
      // SEO 글 제목 생성 프롬프트
      const isReviewStyle = seoStyle === 'review';
      const isHumanStyle = seoStyle === 'human';

      prompt = `당신은 네이버 블로그 클릭률 극대화 제목 전문가입니다.
사람의 뇌는 지루한 걸 싫어합니다. 수백 개의 블로그 글 중 선택받으려면, 뇌에 충격을 주는 제목이 필요합니다.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
글 주제: ${safeTopic}
글 스타일: ${isHumanStyle ? '리얼 휴먼 톤 (AI 티 안 나는 진짜 사람 글)' : isReviewStyle ? '체험 후기형 (고객이 직접 방문한 후기)' : '전문가 정보형 (원장이 전문 지식 전달)'}

## 🔴 네이버 SEO 핵심 규칙 (모든 제목에 무조건 적용)

### 규칙 1: 메인 키워드 "${safeKeyword}"는 반드시 제목 첫 5~10자 안에 배치
네이버는 제목 앞쪽 단어에 가장 큰 가중치를 줍니다.
다른 키워드(연예인, 비교 대상, 트렌드)가 먼저 나오면 그쪽으로 색인됩니다.

❌ 나쁜 예: "배수지 눈썹이 자연스러운 이유 찾다가 ${safeKeyword} 다시 보게 됐음"
   → 네이버가 "배수지 눈썹"으로 색인함. 메인 키워드 노출 실패.

✅ 좋은 예: "${safeKeyword}, 배수지처럼 자연스럽게 만드는 법"
✅ 좋은 예: "${safeKeyword} 작업할 때 배수지 레퍼런스 자주 받는 이유"

### 규칙 2: 메인 키워드의 핵심 명사(눈썹/왁싱/네일/속눈썹 등)는 제목에 단 1번만!
중복되면 키워드 스팸으로 보여서 검색 노출 ↓, 제목도 어색해짐.

❌ 나쁜 예: "${safeKeyword}, 배수지 눈썹처럼 자연스러운 눈썹 만드는 법" (눈썹 3번)
✅ 좋은 예: "${safeKeyword}, 배수지처럼 자연스럽게 만드는 법" (눈썹 1번)
✅ 좋은 예: "${safeKeyword} 작업 중 배수지 레퍼런스 받는 이유" (눈썹 1번)

연예인 이름 / 트렌드 단어 / 비교 대상은 그대로 쓰되, 핵심 명사는 반복하지 마세요.

### 규칙 3: 연예인/트렌드 단어 사용 시 → 반드시 메인 키워드 "다음에" 배치
❌ "수지 눈썹 따라하는 ${safeKeyword}"
✅ "${safeKeyword}으로 수지 따라하기"
✅ "${safeKeyword} 작업 중 수지 사진 자주 받는 이유"

${isHumanStyle ? `## 리얼 휴먼 톤 제목 특별 규칙
이 글은 진짜 사람이 두서없이 쓴 블로그 글입니다. 제목도 사람 같은 느낌이 살아야 합니다.

✅ 좋은 휴먼 톤 제목 예시:
- "${safeKeyword} 진짜 욕 나오는 이야기 좀 할게요"
- "${safeKeyword} 했는데 어제 친구가..."
- "솔직히 ${safeKeyword} 이거 별로예요 (라고 말하긴 좀 그런데)"
- "${safeKeyword} 13년 한 사람의 푸념 좀 들어주세요"
- "암튼 ${safeKeyword} 이거 결론 못 내겠음"
- "${safeKeyword} 받고 왔는데 어떡하지"

❌ 금지된 정연한 제목:
- "${safeKeyword} 잘하는 곳 고르는 5가지 방법"
- "${safeKeyword}, 신중하게 선택해야 하는 이유"
- "${safeKeyword} 전문가가 추천하는 ~"

키워드: 제목 안에 자연스럽게 들어가되, 어색하면 분리해서 사용
톤: 푸념, 두서없음, 솔직함, "..." "ㅋㅋ" "라고 해야 하나" 같은 망설임
` : ''}

${isReviewStyle ? `## 체험 후기형 제목 특별 규칙
이 글은 고객이 직접 방문해서 쓴 후기입니다. 제목도 후기/방문 톤이어야 합니다.
- "~다녀왔어요", "~받아봤는데", "~찾았다", "~후기", "~솔직 리뷰" 같은 체험자 톤 활용
- 실제 네이버 1위 후기 제목 예시:
  - "${safeKeyword}, 밀키 글리터 인생 네일 찾음"
  - "${safeKeyword} 블랙 빼고 깔끔하게 염색한 후기"
  - "${safeKeyword} 생각보다 좋았던 후기"
  - "${safeKeyword} 잘하는 곳 내 눈매 맞춤형 컬링"
  - "${safeKeyword} 깔끔했던 관리"
- 전문가/원장 톤 금지 ("원장이 말하는", "전문가가 추천하는" 등)
` : ''}

## 제목과 본문 시점 일치 — 아래 심리 기법 예시보다 우선
- 선택한 글 스타일의 화자를 모든 제목에서 유지하세요.
- 고객 후기형에서는 고객이 직접 받은 경험만 다루세요. 원장 경력, 여러 고객을 작업한 경험을 제목으로 제안하지 마세요.
- 입력에 없는 작업 건수, 고객 수, 경력, 성공률, 비교 방문 횟수를 꾸며내지 마세요. 숫자는 본문에서 설명할 체크 항목 개수에만 사용하세요.

## 핵심 규칙: 7개의 제목은 반드시 서로 다른 심리 기법을 사용해야 합니다!

### 제목 1 — 상식 파괴형
사람들이 "${safeKeyword}"에 대해 "당연하다"고 생각하는 상식을 정반대로 뒤집어서 "왜?"라는 궁금증을 유발하는 제목.
- 대중이 가진 기존 인식을 역발상으로 뒤집기
- "읽지 마세요", "하지 마세요" 같은 역설적 표현 활용 가능
- 예: "${safeKeyword} 잘한다는 곳, 절대 가지 마세요"
- 예: "${safeKeyword}은 사실 안 하는 게 맞습니다"
- 예: "${safeKeyword} 자주 할수록 오히려 안 좋은 이유"

### 제목 2 — 손실 회피형 (금지/위험)
인간은 생존에 불리한 정보에 본능적으로 반응합니다. "이걸 모르면 손해본다"는 심리를 자극하는 제목.
- "~하면 안 된다", "~하지 마세요", "~할 확률 OO%" 등 손실/위험 암시
- 독자가 "나도 해당되는 거 아냐?" 하고 불안해서 클릭하게 만들기
- 예: "${safeKeyword} 고를 때 이것 모르면 돈 날립니다"
- 예: "${safeKeyword} 받기 전에 이 사진 없으면 절대 가지 마세요"
- 예: "${safeKeyword} 받기 전에 확인할 점"

### 제목 3 — 숫자 + 간접증명형
구체적 숫자와 경험/전문성의 간접증명을 결합하여 신뢰와 호기심을 동시에 주는 제목.
- 추상적 표현 대신 구체적 숫자 사용 (경력, 건수, 비교 횟수 등)
- 전문가/경험자의 간접증명으로 권위감 부여
- 예: "${safeKeyword} 받기 전 확인할 3가지"
- 예: "${safeKeyword} 고를 때 보는 기준"
- 예: "${safeKeyword} 받기 전 비교할 3가지"

### 제목 4 — 자아 흠집형
독자의 자존심을 살짝 건드려서 "뭐라고?" 하는 반응을 유도. 기분 나빠짐 → 글에서 해소 → 동기부여의 3단계 구조.
- 자존심을 건드리되 인격 모독은 절대 금지
- "아직도 ~하세요?", "이것도 모르면서 ~하세요?" 같은 가벼운 도발
- 예: "아직도 ${safeKeyword}을 가격으로 고르세요?"
- 예: "${safeKeyword} 제대로 알지도 못하면서 비싼 곳만 찾는 이유"
- 예: "${safeKeyword} 잘 모르는 사람이 꼭 하는 실수"

### 제목 5 — 트렌드/연예인 연결형
지금 유행하는 연예인 스타일, 시즌 트렌드, SNS 화제를 키워드와 연결해서 "나도 저렇게 되고 싶다"는 욕망을 자극하는 제목.
- 다양한 연예인을 활용하세요 (매번 다른 연예인 사용):
  장원영, 수지, 아이유, 한소희, 제니, 김지원, 차은우, 송혜교, 전지현, 고윤정, 안유진, 카리나, 윈터, 해린, 민지, 다니엘, 뷔, 정국, 차은우, 김수현, 변우석, 선우은숙, 이효리
- 계절, 시즌, 올해 트렌드와 연결해도 좋음
- "~처럼", "~스타일", "올해 유행하는" 등 활용
- 예: "${safeKeyword} 장원영 스타일 vs 한소희 스타일, 뭐가 다를까"
- 예: "${safeKeyword} 요즘 20대가 제일 많이 찾는 스타일"
- 예: "2026 ${safeKeyword} 트렌드, 작년이랑 완전히 달라졌어요"
- 예: "${safeKeyword} 고윤정처럼 자연스러운 눈썹, 아무나 되는 건 아닙니다"
⚠️ 연예인 이름은 해당 업종/키워드와 실제로 연관 있는 사람만 사용하세요.
⚠️ 매번 다른 연예인을 사용하세요. 같은 연예인만 반복하지 마세요.

### 제목 6 — 비교/분석형
같은 키워드 안에서 구체적인 선택지 2~3개를 비교해서 "뭐가 나한테 맞지?" 궁금증을 유발하는 제목.
- 실제로 고민되는 구체적인 옵션을 비교
- "A vs B", "~랑 ~, 뭐가 다를까" 형태
- 예: "${safeKeyword} 투블럭 vs 리프컷, 뭐가 나한테 맞을까"
- 예: "${safeKeyword} 싼 곳 vs 비싼 곳, 진짜 차이는 이거였습니다"

### 제목 7 — ${isReviewStyle ? '방문 후기형' : '공감/경험형'}
${isReviewStyle ? `실제로 다녀온 사람이 쓴 솔직한 후기 느낌의 제목.
⛔ "솔직히"라는 단어 절대 금지!
- 예: "${safeKeyword} 직접 받아봤는데 인생 시술 찾음"
- 예: "${safeKeyword} 방문 후 기억에 남은 점"
- 예: "${safeKeyword} 처음이라 떨렸는데 결과 대박"` : `독자가 실제로 겪었을 법한 경험을 콕 짚어서 "맞아 나도!" 반응을 유발하는 제목.
⛔ "솔직히"라는 단어 절대 금지!
- 예: "${safeKeyword} 망한 경험 있으시죠? 이유가 있어요"
- 예: "${safeKeyword} 하고 후회한 적 있다면 이 글 보세요"
- 예: "${safeKeyword} 할 때마다 마음에 안 드는 이유"`}

## 기법 조합 원칙 (중요!):
- 각 제목의 주된 기법과 독자에게 약속하는 답을 서로 다르게 유지하세요.

## 절대 금지:
- ⛔ "솔직히"라는 단어가 들어간 제목 절대 금지 (가장 중요한 규칙!)
- 1인칭 표현 ("저는", "제가", "저희") 절대 금지
- 영업/유도 표현 ("예약하세요", "상담받으세요") 금지
- 과대광고 표현 금지
- 뻔하고 지루한 제목 금지 (뇌에 충격이 없는 평범한 제목은 쓰지 마세요)
- 마크다운 문법 사용 금지

### 형식:
- 제목 길이: 20~40자 권장
- 7개의 제목 구조, 어투, 분위기가 모두 달라야 합니다

${usedTitlesText}

반드시 다음 JSON 형식으로만 응답하세요 (7개 제목):
{
  "titles": [
    {"title": "상식 파괴형 제목", "style": "상식 파괴형"},
    {"title": "손실 회피형 제목", "style": "손실 회피형"},
    {"title": "숫자+간접증명형 제목", "style": "숫자+간접증명형"},
    {"title": "자아 흠집형 제목", "style": "자아 흠집형"},
    {"title": "트렌드/연예인 연결형 제목", "style": "트렌드형"},
    {"title": "비교/분석형 제목", "style": "비교형"},
    {"title": "${isReviewStyle ? '방문 후기형 제목' : '공감/경험형 제목'}", "style": "${isReviewStyle ? '후기형' : '공감형'}"}
  ]
}`;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        temperature: 1,
        messages: [
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      console.error('Claude API error:', await response.text());
      return NextResponse.json({ error: 'AI 제목 생성에 실패했습니다.' }, { status: 500 });
    }

    const data = await response.json();
    const generatedText = data.content?.[0]?.text || '';

    // JSON 파싱
    try {
      const jsonMatch = generatedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]);
        if (result.titles && Array.isArray(result.titles)) {
          // "솔직히"가 포함된 제목 필터링 - 대체 표현으로 자동 치환
          const filteredTitles = result.titles.map((t: { title: string; style: string }, index: number) => {
            if (contentType === 'seo' && seoStyle === 'review' && resolveArticleStyle('review', t.title) !== 'review') {
              const reviewTitles = ['받기 전 확인한 점', '방문하면서 궁금했던 점', '상담부터 관리까지의 과정', '선택 전에 살펴본 기준', '관리 후 기억해둘 점', '내 눈매에 맞는 디자인 고민', '처음 방문하기 전 알아둘 점'];
              return { ...t, title: `${safeKeyword} ${reviewTitles[index % reviewTitles.length]}` };
            }
            if (t.title.includes('솔직히')) {
              return {
                ...t,
                title: t.title
                  .replace(/^솔직히\s*/, '')  // 시작 부분 제거
                  .replace(/솔직히\s*/g, '사실 ')  // 중간 부분 대체
              };
            }
            return t;
          });
          const titles = pickDiverseTitles(
            uniqueTitles(filteredTitles),
            pastTitlesWithoutKeyword,
            typeof keyword === 'string' ? keyword : '',
          );
          if (titles.length) return NextResponse.json({ titles });
        }
      }
    } catch {
      console.error('JSON parse error:', generatedText);
    }

    return NextResponse.json(
      { error: '새로운 제목을 만들지 못했습니다. 다시 시도해주세요.' },
      { status: 502 },
    );

  } catch (error) {
    console.error('Generate titles error:', error);
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 });
  }
}
