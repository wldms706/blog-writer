import { resolveArticleStyle, getTitleAlignmentRules } from '@/lib/prompts/article-perspective';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkAndIncrementUsage } from '@/lib/usage';
import {
  SEO_REGULATED_PROMPT,
  SEO_REVIEW_STYLE_PROMPT,
  SEO_EXPERIENCE_PROMPT,
  SEO_HUMAN_PROMPT,
  BRANDING_GENERAL_PROMPT,
  BRANDING_REGULATED_PROMPT,
  REGULATED_KEYWORDS,
  BRANDING_TYPE_NAMES,
  TONE_PROMPT_OVERRIDES,
  isLargeKeyword,
  getRandomDiversityKit,
  getExperienceDiversityKit,
  TREATMENT_CONTEXT_RULES,
  filterMedicalTerms,
  filterForeignWords,
  filterListBullets,
  filterBannedWords,
  limitCelebrityMentions,
  limitKeywordMentions,
} from '@/lib/prompts';
// analyzeTopBlogs 제거 — 타샵 상호/내용이 복사되는 문제 발생

export const maxDuration = 120;

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// 사용자 입력 sanitize (프롬프트 인젝션 방지)
function sanitize(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[{}[\]`]/g, '')
    .replace(/\n/g, ' ')
    .slice(0, 200)
    .trim();
}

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
    // Failed requests and failed model calls do not consume a free article.
    const usage = await checkAndIncrementUsage(user.id, false);
    if (!usage.allowed) {
      return NextResponse.json({ error: '무료 체험(3회)을 모두 사용했습니다. 구독하시면 무제한으로 이용할 수 있습니다.', remaining: 0 }, { status: 403 });
    }
    const {
      keyword,
      businessCategory,
      topic,
      purpose,
      readerState,
      selectedTitle,
      contentType = 'seo',
      seoStyle = 'expert',
      brandingType,
      brandingInfo,
      treatmentInfo,
      customPurpose,
      tonePreset = 'warm',
      shopAddress,
      shopHours,
      shopPhone,
      shopParking,
    } = await request.json();

    const safeKeyword = sanitize(keyword);
    const safeTopic = sanitize(topic);
    const safePurpose = sanitize(purpose);
    const safeReaderState = sanitize(readerState);
    const safeSelectedTitle = sanitize(selectedTitle);
    const safeCustomPurpose = sanitize(customPurpose);
    const safeBusinessCategory = sanitize(businessCategory);
    const safeTreatmentInfo = sanitize(treatmentInfo);

    const { data: recentArticles } = await supabase
      .from('histories')
      .select('content')
      .eq('user_id', user.id)
      .eq('keyword', typeof keyword === 'string' ? keyword.trim() : '')
      .order('created_at', { ascending: false })
      .limit(5);

    const previousArticles = (recentArticles || []).map(({ content }) => {
      const lines = (content || '').replace(/\[편집가이드:[^\]]*\]/g, '').trim().split(/\r?\n/);
      const [title, ...body] = lines;
      return {
        title: title.slice(0, 200),
        opening: body.join(' ').replace(/\s+/g, ' ').trim().slice(0, 350),
      };
    });

    // 원장님 스토리/철학 가져오기 (글에 자연스럽게 녹임)
    const { data: profileForStory } = await supabase
      .from('profiles')
      .select('story_motivation, story_priority, story_difference, story_message, story_reward')
      .eq('id', user.id)
      .single();

    const storyParts: string[] = [];
    if (profileForStory?.story_motivation?.trim()) storyParts.push(`이 일을 시작한 계기: ${profileForStory.story_motivation.trim()}`);
    if (profileForStory?.story_priority?.trim()) storyParts.push(`가장 중요하게 생각하는 가치: ${profileForStory.story_priority.trim()}`);
    if (profileForStory?.story_difference?.trim()) storyParts.push(`다른 샵과 다른 점: ${profileForStory.story_difference.trim()}`);
    if (profileForStory?.story_message?.trim()) storyParts.push(`고객에게 전하고 싶은 말: ${profileForStory.story_message.trim()}`);
    if (profileForStory?.story_reward?.trim()) storyParts.push(`가장 보람을 느끼는 순간: ${profileForStory.story_reward.trim()}`);

    const ownerStoryContext = storyParts.length > 0
      ? `\n\n## 원장님의 신념/철학 (글에 자연스럽게 1~2가지만 녹여 표현하세요)
중요: 직접 인용 금지. 자연스러운 어투로 살짝 녹여서, 글 전체의 톤과 메시지에 스며들게 하세요.
${storyParts.map(s => `- ${s}`).join('\n')}\n`
      : '';

    // 규제 업종 여부 확인
    const isRegulatedBusiness = safeBusinessCategory === 'semi-permanent' || safeBusinessCategory === '반영구' || REGULATED_KEYWORDS.some(k => safeKeyword.includes(k));

    // 후기형이면 규제 업종에서도 샵 정보 허용 (손님 후기이므로)
    const allowShopInfo = !isRegulatedBusiness || seoStyle === 'review';

    const shopInfoParts: string[] = [];
    if (allowShopInfo) {
      if (shopAddress?.trim()) shopInfoParts.push(`주소: ${sanitize(shopAddress)}`);
      if (shopHours?.trim()) shopInfoParts.push(`영업시간: ${sanitize(shopHours)}`);
      if (shopPhone?.trim()) shopInfoParts.push(`연락처: ${sanitize(shopPhone)}`);
      if (shopParking?.trim()) shopInfoParts.push(`주차: ${sanitize(shopParking)}`);
    }
    const shopInfoText = shopInfoParts.length > 0 ? shopInfoParts.join(' / ') : '';

    // 매장 정보에 맞는 동적 사진 가이드 생성
    const shopPhotoGuides: string[] = [];
    if (allowShopInfo) {
      if (shopAddress?.trim()) {
        shopPhotoGuides.push('- 매장 위치/주소 안내 문장 바로 위에 [편집가이드: 매장 외관/간판 사진을 넣어주세요] 삽입');
      }
      if (shopParking?.trim()) {
        shopPhotoGuides.push('- 주차 안내 문장 바로 위에 [편집가이드: 주차 공간 사진이 있으면 넣어주세요] 삽입');
      }
      if (shopHours?.trim()) {
        shopPhotoGuides.push('- 영업시간 안내 근처에 [편집가이드: 매장 내부 인테리어 사진을 넣어주세요] 삽입');
      }
    }
    const shopPhotoGuideText = shopPhotoGuides.length > 0
      ? `\n⚠️ 매장 정보 관련 사진 가이드 (반드시 해당 내용 근처에 배치):\n${shopPhotoGuides.join('\n')}\n`
      : '';

    let systemPrompt: string;
    let userPrompt: string;

    // 비규제 업종에만 톤 오버라이드 적용
    const toneOverride = (!isRegulatedBusiness && tonePreset && TONE_PROMPT_OVERRIDES[tonePreset]) ? `\n\n${TONE_PROMPT_OVERRIDES[tonePreset]}` : '';

    if (contentType === 'branding') {
      // 브랜딩 글 생성
      systemPrompt = (isRegulatedBusiness ? BRANDING_REGULATED_PROMPT : BRANDING_GENERAL_PROMPT) + toneOverride;
      const brandingTypeName = BRANDING_TYPE_NAMES[brandingType] || '브랜딩';

      // 구조화된 브랜딩 정보를 상세 텍스트로 변환
      let detailedInfo = '';
      if (brandingInfo && brandingType) {
        const info = brandingInfo[brandingType];
        if (brandingType === 'recruit' && info) {
          const { courseName, targetStudent, curriculum, benefit } = info;
          detailedInfo = `
## 교육 과정 정보 (이 정보를 바탕으로 수강생 모집 글을 작성하세요)
- 교육 과정명: ${courseName || '미입력'}
- 대상: ${targetStudent || '미입력'}
- 커리큘럼/수업 내용: ${curriculum || '미입력'}
- 수강 혜택/강점: ${benefit || '미입력'}`;
        } else if (brandingType === 'philosophy' && info) {
          const { coreValue, difference, whyPhilosophy, message } = info;
          detailedInfo = `
## 샵의 철학/신념 (이 정보를 바탕으로 글을 작성하세요)
- 가장 중요한 가치: ${coreValue || '미입력'}
- 다른 샵과 다른 점: ${difference || '미입력'}
- 그런 철학을 갖게 된 이유: ${whyPhilosophy || '미입력'}
- 고객에게 전하고 싶은 메시지: ${message || '미입력'}`;
        }
      }

      userPrompt = `다음 조건에 맞는 뷰티 브랜딩 블로그 글을 작성해주세요.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
브랜딩 종류: ${brandingTypeName}
${safeSelectedTitle ? `제목: ${safeSelectedTitle}` : ''}
${detailedInfo}

## 브랜딩 종류별 글 구조

${brandingType === 'recruit' ? (isRegulatedBusiness ? `
### 수강생 모집 글 구조 (규제 업종):
⚠️ 직접적인 홍보가 아닌, 교육 과정 정보 전달 형태로 작성하세요.
1. 반영구/두피문신 분야에 관심 있는 사람들의 고민으로 시작
2. 이 분야를 배우면 어떤 점이 좋은지 (전직, 부업, 스킬업 등 일반론)
3. 교육 과정 선택 시 확인해야 할 사항 (커리큘럼, 실습, 수료 후 지원 등)
4. 위 교육 과정 정보를 자연스럽게 녹여서 안내
5. 마무리: 충분히 비교해보고 결정하라는 조언
- 1인칭 금지. 주어 생략 또는 수동태 사용
- 특정 업체명/브랜드명 절대 금지
` : `
### 수강생 모집 글 구조:
1. 이 분야에 관심 있는 사람들의 고민이나 궁금증으로 시작
2. 교육 과정 소개 — 위 정보의 "교육 과정명", "커리큘럼" 활용
3. 어떤 분들에게 적합한지 — 위 정보의 "대상" 활용
4. 수강 혜택과 강점 — 위 정보의 "수강 혜택/강점" 활용
5. 마무리: 문의/상담 안내
- 1인칭("저는", "제가") 자연스럽게 사용 가능
- 입력된 교육 과정 정보를 자연스럽게 문장으로 풀어서 작성
`) : ''}

${brandingType === 'philosophy' ? (isRegulatedBusiness ? `
### 정보성 글 구조 (규제 업종):
⚠️ 샵 철학이 아닌, 업계 정보 전달 글로 작성하세요.
1. 눈썹문신/반영구 업계의 일반적인 현상이나 트렌드
2. 시술 선택 시 중요하게 봐야 할 가치들 (일반론)
3. 좋은 시술의 조건, 피해야 할 것들
4. 시술 후 관리의 중요성
5. 마무리: 신중한 선택을 위한 조언
- 절대 금지: 특정 샵/시술자 언급, 자기 홍보, 고객 만족 언급
` : `
### 철학/신념 글 구조:
1. 업계의 일반적인 현상이나 트렌드 언급
2. 이 샵이 다르게 생각하는 점 (위 정보의 "다른 샵과 다른 점" 활용)
3. 왜 그런 철학을 갖게 되었는지 (위 정보의 "그런 철학을 갖게 된 이유" 활용)
4. 가장 중요하게 생각하는 가치 (위 정보의 "가장 중요한 가치" 활용)
5. 마무리 메시지 (위 정보의 "고객에게 전하고 싶은 메시지" 활용)
- 1인칭("저는", "제가") 사용하여 자신의 철학을 진솔하게 전달
- 입력된 정보를 자연스럽게 문장으로 풀어서 작성
`) : ''}

${shopInfoText ? (isRegulatedBusiness ? `
⚠️ 안내 정보 (글 마지막에):
본문 마무리 후, 아래 정보를 주어 없이 수동태로 짧게 안내하세요.
예: "평일 야간 및 주말에도 예약제로 운영되고 있다. 전용 주차 공간이 완비되어 있다."
${shopInfoText}
${shopPhotoGuideText}` : `
⚠️ 샵 정보 (글 마지막에 짧게):
글 마무리 후, 아래 정보를 1~2문장으로 짧게 넣어주세요.
예: "저희는 ○○동에 있고요, 평일 10시~20시까지 운영하고 있어요. 주차도 가능합니다."
${shopInfoText}
${shopPhotoGuideText}`) : ''}

⚠️ 중요 규칙:
${isRegulatedBusiness ? `
## 규제 업종 필수 준수사항 (반영구/눈썹문신)
- 자기 홍보 절대 금지: "이 샵이 시술 잘한다", "고객이 만족한다", "추천으로 방문한다" 등 금지
- 1인칭 금지: "저는", "제가", "저희" 사용 금지
- 특정 샵 언급 금지: "이 샵에서는", "이 샵의 원장은" 금지
- 결과/후기 언급 금지: "감탄사를 연발", "자연스럽다는 칭찬" 금지
- 대신: 업종에 대한 일반적인 정보, 좋은 샵 고르는 기준, 시술 전 알아야 할 것 등 정보 전달 중심으로 작성` : `- 1인칭("저는", "제가") 자연스럽게 사용 가능`}
- "예약하세요", "상담받으세요" 등 영업 표현 금지
- 진정성 있고 따뜻한 톤으로 작성
- 위에 제공된 정보를 최대한 활용하여 구체적이고 개성 있는 글 작성

${safeSelectedTitle ? `제목은 "${safeSelectedTitle}"을 그대로 사용하세요.
⚠️⚠️⚠️ 제목-본문 일치 (최우선 규칙):
- 제목 "${safeSelectedTitle}"이 던지는 질문/주장/약속을 본문에서 반드시 답하세요
- 제목에서 언급한 핵심 포인트가 본문의 중심 주제가 되어야 합니다
- 제목과 무관한 내용으로 본문을 채우면 글 전체 거부됩니다
- 도입부 첫 2~3문장에서 제목의 맥락을 바로 이어가세요` : '제목을 첫 줄에 쓰고,'} 한 줄 띄운 후 본문을 작성해주세요.

⚠️⚠️⚠️ 키워드 "${safeKeyword}" 배치 (네이버 노출 핵심 — 이 규칙을 어기면 글 전체 거부):
- 제목에 반드시 "${safeKeyword}" 1회 포함 (필수)
- 본문 첫 2~3문장 이내에 "${safeKeyword}" 1회 (필수 — 없으면 거부)
- 본문 중간에 "${safeKeyword}" 1회 (필수)
- 본문 마지막 2~3문장 이내에 "${safeKeyword}" 1회 (필수 — 없으면 거부)
- 합계: 제목을 빼고 본문에 "${safeKeyword}"가 정확히 3회만 등장해야 함 (4회 이상 금지)
- 지역과 시술명을 띄어 쓴 변형(예: "지역에서 시술명")도 1회로 칩니다. 나머지 자리에서는 지역을 빼고 시술명만 쓰세요
- "${safeKeyword}"를 정확히 그대로 써야 함 (띄어쓰기, 순서 변경 금지)

⚠️ 마크다운 절대 금지. 순수 텍스트로만 작성하세요.

⚠️⚠️⚠️ 글자수 (절대 규칙):
- [편집가이드: ...] 줄을 전부 삭제한 뒤 순수 본문만 공백 제외 2,000자를 목표로 작성하세요
- 1,500자 미만이면 거부입니다
- 각 소제목 섹션을 3문단 이상 충실하게 쓰세요`;

    } else {
      // SEO 글 생성 분기:
      // - 휴먼톤(human): AI 티 안 나는 진짜 사람 글 (최우선)
      // - 후기형(review): 손님 체험 후기 (규제/비규제 무관)
      // - 전문가형(expert) + 규제: 전문 정보 전달 (기존 반영구 규칙 적용)
      // - 전문가형(expert) + 비규제: 원장 시점 정보 공유
      const effectiveStyle = resolveArticleStyle(seoStyle, safeSelectedTitle);
      const useHumanStyle = effectiveStyle === 'human';
      const useExperienceStyle = effectiveStyle === 'review';
      systemPrompt = useHumanStyle
        ? `${SEO_HUMAN_PROMPT}${toneOverride}`
        : useExperienceStyle
          ? `${SEO_EXPERIENCE_PROMPT}${toneOverride}`
          : isRegulatedBusiness
            ? SEO_REGULATED_PROMPT
            : `${SEO_REVIEW_STYLE_PROMPT}${toneOverride}`;

      if (useHumanStyle) {
        // 리얼 휴먼 톤: 간결한 user prompt + SEO_HUMAN_PROMPT가 톤 담당
        userPrompt = `다음 조건에 맞는 진짜 사람이 쓴 것처럼 자연스러운 블로그 글을 작성해주세요.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
글 주제: ${safeTopic}
${safeSelectedTitle ? `제목: ${safeSelectedTitle}` : ''}

⚠️ 시스템 프롬프트의 "리얼 휴먼 톤" 가이드를 반드시 지켜주세요:
- "정말", "확실히", "솔직히" 같은 부사 절대 금지
- 정연한 1-2-3 구조 금지
- "여러분", "~하시기 바랍니다" 절대 금지
- 결론 흐지부지 OK, 질문으로 끝내기 OK
- "..." "ㅋㅋ" "ㅠㅠ" 자연스럽게
- 구체적 디테일 (시간, 숫자, 사람) 살리기
- 갑자기 옆길로 새는 부분 만들기
- 문장 길이 들쭉날쭉하게

${safeCustomPurpose ? `⚠️ 반드시 전달할 내용: ${safeCustomPurpose}\n` : ''}${safeTreatmentInfo ? `⚠️ 반드시 포함할 시술 정보: ${safeTreatmentInfo}\n` : ''}${shopInfoText ? `⚠️ 가게 정보 (자연스럽게 글 안에 녹이세요):\n${shopInfoText}\n${shopPhotoGuideText}\n` : ''}

⚠️ 키워드 "${safeKeyword}"는 제목을 빼고 본문에 정확히 3회만 (도입 1회, 중간 1회, 마무리 1회). 다른 자리에서는 지역 없이 시술명만
⚠️ 본문 1500자 이상 (편집가이드 제외)
⚠️ 마크다운 금지, 순수 텍스트만`;
      } else if (isRegulatedBusiness && !useExperienceStyle) {
        // 규제 업종: 기존 전문가 시점 프롬프트 유지
        const diversity = getRandomDiversityKit();

        userPrompt = `다음 조건에 맞는 전문 정보 블로그 글을 작성해주세요.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
글 주제: ${safeTopic}

⚠️ 주제 "${safeTopic}"에 집중하세요. 주제와 무관한 내용은 넣지 마세요

⚠️⚠️⚠️ 업종 범위 제한 (절대 규칙):
이 글은 "${safeBusinessCategory}" 업종의 글입니다.
- "${safeBusinessCategory}" 업종에 해당하는 내용만 작성하세요
- 다른 업종의 내용을 절대 섞지 마세요
${safeSelectedTitle ? `제목: ${safeSelectedTitle}

⚠️⚠️⚠️ 제목 기반 글 방향 (가장 중요):
제목 "${safeSelectedTitle}"이 핵심입니다. 이 제목이 말하는 주제/관점/약속이 글 전체를 관통해야 합니다.
다른 제목이었다면 완전히 다른 내용이 나와야 합니다. 제목과 무관한 일반론 나열은 거부됩니다.` : ''}

## 이번 글의 관점/앵글 (가장 중요! 이 관점으로 글 전체를 관통하세요)
${diversity.angle}

## 도입부 스타일 (반드시 이 방식으로 글을 시작하세요)
${diversity.introStyle}

## 글의 톤/화법 (글 전체에 이 톤을 유지하세요)
${diversity.tone}

## 첫 문장 방향 (이 맥락에서 시작하되, 그대로 복사하지 말고 키워드에 맞게 변형하세요)
"${diversity.openingSeed}"

${safeCustomPurpose ? `
⚠️⚠️ 최우선 반영 필수: 아래 내용을 글 전체에서 핵심 메시지로 담아주세요.
⚠️ 반드시 전달할 내용: ${safeCustomPurpose}
` : ''}
${safeTreatmentInfo ? `
⚠️⚠️ 필수 반영: 이 샵의 특별한 시술/프로그램 정보
아래 내용을 본문의 숫자 소제목 중 하나로 자연스럽게 녹여서 포함하세요.
1인칭 없이 객관적으로 서술하세요.
⚠️ 반드시 포함할 내용: ${safeTreatmentInfo}
` : ''}

⚠️ 이 글은 규제 업종(반영구/두피문신)입니다:
- 1인칭(저는, 제가, 저희, 우리) 절대 금지. 주어 생략하거나 수동태 사용
- "눈썹", "문신", "반영구", "두피" 각 단어 10회 이하
- 이 시술/기법만의 구체적인 기술 원리를 깊이 있게 다뤄주세요
- 본문은 "1. 소제목" 형태의 숫자 소제목 3~4개로 구성
${shopInfoText ? `
⚠️ 안내 정보 (글 마지막에):
본문 마무리 후, 아래 정보를 주어 없이 수동태로 짧게 안내하세요.
${shopInfoText}
${shopPhotoGuideText}` : ''}`;

      } else if (useExperienceStyle) {
        // 후기형 (규제/비규제 무관): 손님 체험 후기 프롬프트
        const expDiversity = getExperienceDiversityKit();

        userPrompt = `다음 조건에 맞는 체험 후기 스타일 블로그 글을 작성해주세요.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
글 주제: ${safeTopic}

⚠️ 주제 "${safeTopic}"에 집중하세요. 주제와 무관한 내용은 넣지 마세요

⚠️⚠️⚠️ 업종 범위 제한 (절대 규칙):
이 글은 "${safeBusinessCategory}" 업종의 글입니다.
- "${safeBusinessCategory}" 업종에 해당하는 내용만 작성하세요
- 다른 업종(두피, 헤어, 네일, 왁싱 등)의 내용을 절대 섞지 마세요
- 키워드 "${safeKeyword}"와 업종 "${safeBusinessCategory}"에 100% 맞는 내용만 작성하세요
${safeSelectedTitle ? `제목: ${safeSelectedTitle}

⚠️⚠️⚠️ 제목 기반 글 방향 (가장 중요):
제목 "${safeSelectedTitle}"이 핵심입니다. 이 제목이 말하는 주제/관점/약속이 글 전체를 관통해야 합니다.
- 제목에서 언급한 핵심 포인트가 본문의 중심 주제가 되어야 합니다
- 제목과 무관한 내용으로 본문을 채우면 글 전체 거부됩니다
- 도입부 첫 2~3문장에서 제목의 맥락을 바로 이어가세요` : ''}

## 이번 글의 도입부 (반드시 이 방식으로 시작하세요)
${expDiversity.introStyle}

## 소제목 스타일
${expDiversity.headingStyle}

## 이번 글의 톤 (글 전체에 이 톤을 유지하세요)
${expDiversity.tone}

## 체험 후기 필수 요소
- 화자는 "체험자/방문자" — 1인칭으로 자연스럽게 경험을 서술
- 감정 흐름: 고민 → 검색 → 발견 → 방문 → 시술 → 결과 → 추천
- 시술자(원장/선생님) 대화를 큰따옴표로 직접 인용 최소 3회
- 짧은 문장 (2~3줄) + 문단마다 빈 줄
- 업체 정보(이름, 주소, 지도 위치)를 글 초반~중반에 자연스럽게 배치
- 시술 과정을 3~5단계로 나눠서 감각 묘사와 함께 상세히
- 비포/애프터 변화 묘사
- 애프터케어(관리법, 주의사항) 안내로 실용성 추가
- 마무리는 "정착할 생각", "재방문 의향", "다음엔 뭐할지 기대" 등으로

${safeCustomPurpose ? `
⚠️⚠️ 최우선 반영 필수: 아래 내용을 글 전체에서 핵심 메시지로 담아주세요.
단순 언급이 아니라, 이 내용이 글의 중심 주제가 되어야 합니다.
⚠️ 반드시 전달할 내용: ${safeCustomPurpose}
` : ''}
${safeTreatmentInfo ? `
⚠️⚠️ 필수 반영: 이 샵의 특별한 시술/프로그램 정보
아래 내용을 체험자가 직접 경험한 것처럼 자연스럽게 녹여서 포함하세요.
시술자가 설명해준 내용을 대화 인용으로 녹이면 가장 자연스럽습니다:
- "선생님이 ○○ 방식으로 진행해주셨는데, 확실히 다르더라고요"
- "원장님이 '이 기법은 ○○해서 결과가 더 좋다'고 설명해주셨어요"

⚠️ 반드시 포함할 내용: ${safeTreatmentInfo}
` : ''}

⚠️ 업종 키워드 반복 제한:
- 업종 단어는 각각 10회 이하
${isRegulatedBusiness ? `
⚠️ 반영구/눈썹문신 업종 손님 후기 주의사항:
- 시술자가 쓰는 글이 아닌, 손님이 직접 방문해서 쓴 후기 톤 유지
- "원장님이 시술해주셨다", "선생님이 해주셨다" 등 손님 시점 표현 사용
- 1인칭 "저는", "제가"는 손님 기준으로만 사용 (샵 주인이 아님)
- 의료 행위 느낌 표현 금지: "치료", "진료", "처방", "환자" 등 대신 "관리", "상담", "고객" 사용
- 과장된 효과 표현 금지: "완벽", "부작용 0%", "영구" 등` : ''}
${shopInfoText ? `
⚠️ 샵 정보 (글 초반~중반에 자연스럽게):
"검색하다가 발견한 곳", "후기 좋은 곳으로 골랐다" 등의 맥락으로 아래 정보를 녹여주세요.
${shopInfoText}
${shopPhotoGuideText}` : ''}`;
      } else {
        // 비규제 업종 + 전문가형: 기존 시술자 관점 프롬프트
        const diversity = getRandomDiversityKit();

        userPrompt = `다음 조건에 맞는 시술자 관점의 블로그 글을 작성해주세요.

키워드: ${safeKeyword}
업종: ${safeBusinessCategory}
글 주제: ${safeTopic}

⚠️ 주제 "${safeTopic}"에 집중하세요. 주제와 무관한 내용은 넣지 마세요

⚠️⚠️⚠️ 업종 범위 제한 (절대 규칙):
이 글은 "${safeBusinessCategory}" 업종의 글입니다.
- "${safeBusinessCategory}" 업종에 해당하는 내용만 작성하세요
- 다른 업종의 내용을 절대 섞지 마세요
${safeSelectedTitle ? `제목: ${safeSelectedTitle}

⚠️⚠️⚠️ 제목 기반 글 방향 (가장 중요):
제목 "${safeSelectedTitle}"이 핵심입니다. 이 제목이 말하는 주제/관점/약속이 글 전체를 관통해야 합니다.
다른 제목이었다면 완전히 다른 내용이 나와야 합니다.` : ''}

## 이번 글의 구조 (이 구조를 따라 작성하세요)
${diversity.structure}

## 이번 글의 관점/앵글
${diversity.angle}

## 도입부 스타일
${diversity.introStyle}

## 글의 톤/화법
${diversity.tone}

## 첫 문장 방향
"${diversity.openingSeed}"

${safeCustomPurpose ? `⚠️⚠️ 최우선 반영 필수: ${safeCustomPurpose}` : ''}
${safeTreatmentInfo ? `⚠️⚠️ 필수 반영 시술 정보: ${safeTreatmentInfo}` : ''}

⚠️ 업종 키워드 반복 제한: 각각 10회 이하
${shopInfoText ? `⚠️ 샵 정보 (글 마지막에 짧게): ${shopInfoText}${shopPhotoGuideText}` : ''}`;
      }

      // 공통 부분: 제목, 키워드 배치, 글자수
      userPrompt += `

위 조건을 반영하여, ${isRegulatedBusiness ? '독자에게 깊이 있는 전문 정보를 전달하는 글' : useExperienceStyle ? '실제 방문 체험 후기처럼 자연스럽고 생동감 있는 글' : '시술자가 본인 블로그에 쓰는 자연스러운 정보 공유 글'}을 작성해주세요.
⚠️ 글의 첫 줄에 반드시 제목을 쓰세요:
${safeSelectedTitle ? `첫 줄: ${safeSelectedTitle}
(이 제목을 반드시 글의 맨 첫 줄에 그대로 출력하세요)
그 다음 한 줄 비우고 본문을 시작하세요.
- 제목이 던지는 질문/주장을 본문에서 반드시 답하세요` : '직접 제목을 만들어서 첫 줄에 쓰고, 한 줄 비운 후 본문을 시작하세요.'}

${isLargeKeyword(safeKeyword) ? `
⚠️ 키워드 "${safeKeyword}" 배치 필수 (큰 지역 키워드):
- 제목에 반드시 1회 포함
- 제목을 빼고 본문에 "${safeKeyword}"를 정확히 3회만 언급 (4회 이상 절대 금지)
- 배치 규칙 (반드시 골고루 분산):
  ① 도입부 (첫 2~3문장 내) — 반드시 1회
  ② 본문 중간 — 반드시 1회
  ③ 마무리 (마지막 2~3문장 내) — 반드시 1회
- 한 문단에 2회 이상 몰아넣기 절대 금지
` : `
⚠️⚠️⚠️ 키워드 "${safeKeyword}" 배치 (네이버 노출 핵심 — 이 규칙 어기면 글 전체 거부):
- 제목에 반드시 "${safeKeyword}" 1회 포함 (필수)
- 제목을 빼고 본문에 "${safeKeyword}"가 정확히 3회만 등장해야 함 (4회 이상 금지)
- 배치 규칙 (반드시 골고루 분산):
  ① 도입부 (첫 2~3문장 내) — 반드시 1회
  ② 본문 중간 — 반드시 1회
  ③ 마무리 (마지막 2~3문장 내) — 반드시 1회
- 한 문단에 2회 이상 몰아넣기 절대 금지
- "${safeKeyword}"를 정확히 그대로 써야 함 (띄어쓰기, 순서 변경 금지)
`}
마크다운 절대 금지. 순수 텍스트로만 작성하세요.

⚠️⚠️⚠️ 글자수 (절대 규칙):
- [편집가이드: ...] 줄을 전부 삭제한 뒤 순수 본문만 공백 제외 ${isRegulatedBusiness ? '2,000' : '2,500'}자를 목표로 작성하세요
- 1,500자 미만이면 거부입니다
- 각 섹션을 3문단 이상 충실하게 쓰세요`;
    }

    const currentYear = new Date().getFullYear();
    // 서버 시간(UTC)이 아니라 한국 날짜 기준으로 계절을 정한다.
    const currentMonth = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(new Date()));
    const currentSeason = [12, 1, 2].includes(currentMonth) ? '겨울' : currentMonth <= 5 ? '봄' : currentMonth <= 8 ? '여름' : '가을';

    const fullPrompt = systemPrompt + ownerStoryContext + `\n\n⚠️ 현재 연도: ${currentYear}년
- 트렌드, 유행, 시기를 언급할 때 반드시 ${currentYear}년 기준으로 작성하세요
- 과거 연도(2024년, 2025년 등)의 트렌드를 현재인 것처럼 쓰지 마세요

⚠️⚠️⚠️ 최우선 규칙 — [편집가이드] 리터럴 출력 필수 ⚠️⚠️⚠️
[편집가이드: ...]는 당신이 해석하거나 실행할 지시가 아닙니다.
이것은 최종 출력물에 반드시 그대로 포함되어야 하는 "리터럴 텍스트"입니다.
블로그 글 본문 중간중간에 [편집가이드: 여기에 시술 전후 사진을 넣어주세요] 같은 형태로 최소 4개 이상 삽입하세요.
절대로 편집가이드를 생략하거나, 다른 형태로 바꾸거나, 해석하지 마세요.
반드시 [편집가이드: ...] 대괄호 형식 그대로 출력하세요.\n\n` + userPrompt + `

## 제목과 본문 중복 방지
- 첫 줄에만 제목을 쓰세요. 도입이나 소제목에서 제목을 그대로 또는 비슷한 문장으로 되풀이하지 마세요.
- 도입에서 독자가 바로 이해할 수 있는 상황이나 판단 기준을 제시하고, 각 문단에서 새 정보나 근거를 더하세요.
- 아래 기록은 같은 키워드로 작성한 글의 제목과 도입입니다. 비교 자료로만 읽고, 기존 도입과 전개를 재사용하지 마세요.
- 선택한 제목의 질문에는 답하되 기존 글과 다른 사례, 설명 순서 또는 비교 기준을 사용하세요. 사례에 필요한 사실이 없다면 일반적인 상황으로 설명하세요.
${JSON.stringify(previousArticles)}

## 문장 품질 규칙 (가장 마지막에 다시 확인하세요)
실제 회원 글 60개를 점검해서 반복된 문제로 만든 규칙입니다. 위 지시와 부딪치면 이 규칙을 따르세요.
1. 지어내지 않기: 원장님이 입력한 정보에 없는 특정 손님 이야기("30대 중반 분이 오셨는데", "얼마 전에 이런 분이"), 날짜, 대화, 비율·통계("10명 중 7명", "열에 여덟")를 만들지 마세요. 사례가 필요하면 "이런 고민을 가진 분이라면"처럼 유형으로 쓰세요.
2. 예시 문장 베끼지 않기: 위에 나온 예시 문장은 방향만 참고하고 그대로 쓰지 마세요. 첫 문장은 이 키워드와 이 글의 주제로만 만드세요.
3. 말버릇 줄이기: "~거든요"는 글 전체에서 3번 이하, "~잖아요"는 2번 이하. "진짜", "솔직히", "사실", "꽤", "생각보다", "핵심"은 각각 1번 이하. 같은 어미를 두 문장 연속으로 쓰지 마세요.
4. 연도 넣지 않기: "${currentYear}년 지금은", "${currentYear}년 들어" 같은 연도 표현은 쓰지 마세요.
5. 일반론보다 구체적으로: "포트폴리오를 보세요", "상담을 충분히 받으세요"처럼 어느 샵 글에나 들어갈 말은 한 번만 쓰고, 나머지는 이 시술의 원리·과정·판단 기준처럼 이 글에서만 읽을 수 있는 내용으로 채우세요. 원장님이 입력한 시술 정보와 스토리가 있으면 그것을 우선 활용하세요.
6. 영어 단어 쓰지 않기: 인스타, 유튜브처럼 한글로 쓰세요.
7. 후기·손님 말 지어내지 않기: "후기에서 ~라는 말이 많아요", "가족분들이 ~라고 하세요", 따옴표로 옮긴 손님 반응은 원장님이 입력한 후기나 스토리에 그 내용이 있을 때만 쓰세요. 없으면 "이런 결과를 원하는 분이 많아요"처럼 일반적인 바람으로 쓰세요.
8. 계절 맞추기: 지금은 ${currentMonth}월(${currentSeason})입니다. 계절을 언급한다면 지금 계절만 쓰고, 다른 계절("봄이 되면", "여름이면")로 시작하지 마세요.
9. 연예인 이름: 제목에 연예인 이름이 있어도 본문에서는 1~2번만 쓰고, 메인 키워드보다 많이 쓰지 마세요.`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 8192,
        temperature: 1,
        system: `당신은 뷰티샵 블로그 전문 작가입니다. 반드시 지켜야 할 절대 규칙:
1. [편집가이드] 줄을 제외한 순수 본문을 공백 제외 최소 1,800자 이상 작성하세요. 1,500자 미만이면 실패입니다.
2. 글을 짧게 끝내지 마세요. 각 섹션을 3문단 이상 충실하게 작성하세요.
3. 마크다운 금지. 순수 텍스트만 출력하세요.
4. 제목 다음, 소제목 앞뒤, 문단 사이에는 반드시 빈 줄을 하나 넣으세요 (줄바꿈 두 번). 각 문단은 2~3문장으로 나누고, 긴 본문을 한 문단으로 이어 쓰지 마세요. 편집가이드는 독립된 줄로 쓰세요.
5. 현재 연도: ${currentYear}년
${TREATMENT_CONTEXT_RULES}
${getTitleAlignmentRules(safeSelectedTitle)}`,
        messages: [
          { role: 'user', content: fullPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Claude API error:', errorData);

      if (response.status === 429) {
        return NextResponse.json(
          { error: 'API 사용량 한도를 초과했습니다. 잠시 후 다시 시도해주세요.' },
          { status: 429 },
        );
      }

      return NextResponse.json({ error: 'AI 생성에 실패했습니다.' }, { status: 500 });
    }

    const data = await response.json();
    if (data.stop_reason === 'max_tokens') {
      return NextResponse.json({ error: '글이 끝까지 생성되지 않았습니다. 다시 시도해주세요.' }, { status: 502 });
    }
    const generatedText = data.content?.[0]?.text || '';

    if (!generatedText) {
      console.error('Claude empty response:', JSON.stringify(data));
      return NextResponse.json({ error: '생성된 텍스트가 없습니다.' }, { status: 500 });
    }

    // 후처리 필터 파이프라인
    let filteredText = filterMedicalTerms(generatedText);
    filteredText = filterForeignWords(filteredText);
    filteredText = filterListBullets(filteredText, isRegulatedBusiness);
    filteredText = filterBannedWords(filteredText);
    filteredText = limitCelebrityMentions(filteredText, typeof keyword === 'string' ? keyword : '');
    filteredText = limitKeywordMentions(filteredText, typeof keyword === 'string' ? keyword : '');
    // 반영구 대법원 무죄 판결 이후 1인칭 허용 (네이버 정책은 별개라 영업조만 주의)
    // filterFirstPerson 제거 — 1인칭("저는", "제가") 자연스럽게 사용 가능

    const [titleLine, ...bodyLines] = filteredText.trimStart().split(/\r?\n/);
    const title = titleLine.trim();
    if (title && bodyLines.some(line => line.trim() === title)) {
      filteredText = [titleLine, ...bodyLines.filter(line => line.trim() !== title)].join('\n');
    }

    if (!filteredText.trim()) {
      return NextResponse.json({ error: '생성된 본문이 비어있습니다. 다시 시도해주세요.' }, { status: 500 });
    }
    const recorded = await checkAndIncrementUsage(user.id, true);
    if (!recorded.allowed) {
      return NextResponse.json({ error: '무료 체험(3회)을 모두 사용했습니다.', remaining: 0 }, { status: 403 });
    }
    return NextResponse.json({ content: filteredText });
  } catch (error) {
    console.error('Generate error:', error);
    return NextResponse.json({ error: '서버 오류가 발생했습니다.' }, { status: 500 });
  }
}
