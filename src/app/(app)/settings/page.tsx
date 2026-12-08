'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSettings, saveSettings, clearAllHistory, getProfile, saveProfile, type AppSettings, type UserProfile, type BlogIndexLevel } from '@/lib/storage';
import { BUSINESS_CATEGORIES } from '@/data/constants';
import { createClient } from '@/lib/supabase/client';

interface Subscription {
  plan_id: string;
  plan_name: string;
  status: string;
  price: number;
  next_billing_at: string | null;
  card_company: string | null;
  card_number: string | null;
}

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings>({
    defaultBusinessCategory: null,
    keywordPresets: [],
  });
  const [profile, setProfile] = useState<UserProfile>({
    name: '',
    businessName: '',
    locationCity: '',
    locationDistrict: '',
    locationNeighborhood: '',
    blogUrl: '',
    blogIndexLevel: null,
    blogIndexCheckedAt: null,
    shopAddress: '',
    shopHours: '',
    shopPhone: '',
    shopParking: '',
    phone: '',
    marketingAgreed: false,
    storyMotivation: '',
    storyPriority: '',
    storyMessage: '',
    storyDifference: '',
    storyReward: '',
  });
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelReasonOther, setCancelReasonOther] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [showUpgradeConfirm, setShowUpgradeConfirm] = useState(false);
  const [upgradeInfo, setUpgradeInfo] = useState<{ amount: number; remainingDays: number } | null>(null);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
        const [s, p] = await Promise.all([
          getSettings(user.id),
          getProfile(user.id),
        ]);
        setSettings(s);
        setProfile(p);

        // 구독 정보 가져오기
        const { data: subData } = await supabase
          .from('subscriptions')
          .select('plan_id, plan_name, status, price, next_billing_at, card_company, card_number')
          .eq('user_id', user.id)
          .single();

        if (subData) {
          setSubscription(subData);
        }
      }
      setLoading(false);
    }
    load();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  const handleSaveSettings = async (updated: AppSettings) => {
    setSettings(updated);
    if (userId) {
      await saveSettings(userId, updated);
      showToast('저장되었습니다');
    }
  };

  const handleSaveProfile = async (updated: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...updated }));
    if (userId) {
      const success = await saveProfile(userId, updated);
      if (success) {
        showToast('저장되었습니다');
      } else {
        showToast('저장에 실패했습니다. 다시 시도해주세요.');
      }
    }
  };

  const handleClearHistory = async () => {
    if (userId) {
      await clearAllHistory(userId);
    }
    setShowClearConfirm(false);
    showToast('히스토리가 삭제되었습니다');
  };

  // 블라이 지수 체계 (4그룹: 최적, 준최 상위(5~7), 준최 하위(1~4), 일반)
  const BLOG_INDEX_OPTIONS: { value: NonNullable<BlogIndexLevel>; label: string; group: string; color: string }[] = [
    { value: 'optimal3', label: '최적 3', group: 'optimal', color: 'green' },
    { value: 'optimal2', label: '최적 2', group: 'optimal', color: 'green' },
    { value: 'optimal1', label: '최적 1', group: 'optimal', color: 'green' },
    { value: 'sub7', label: '준최 7', group: 'sub-high', color: 'blue' },
    { value: 'sub6', label: '준최 6', group: 'sub-high', color: 'blue' },
    { value: 'sub5', label: '준최 5', group: 'sub-high', color: 'blue' },
    { value: 'sub4', label: '준최 4', group: 'sub-low', color: 'yellow' },
    { value: 'sub3', label: '준최 3', group: 'sub-low', color: 'yellow' },
    { value: 'sub2', label: '준최 2', group: 'sub-low', color: 'yellow' },
    { value: 'sub1', label: '준최 1', group: 'sub-low', color: 'yellow' },
    { value: 'sub0', label: '일반', group: 'general', color: 'gray' },
  ];

  const getBlogLevelText = (level: string | null) => {
    const option = BLOG_INDEX_OPTIONS.find(o => o.value === level);
    if (!option) return '미측정';

    if (option.group === 'optimal') return `${option.label} (경쟁 키워드 도전 가능)`;
    if (option.group === 'sub-high') return `${option.label} (동 단위 키워드)`;
    if (option.group === 'sub-low') return `${option.label} (세부 키워드 조합)`;
    return `${option.label} (틈새 키워드 집중)`;
  };

  const getBlogLevelColor = (level: string | null) => {
    const option = BLOG_INDEX_OPTIONS.find(o => o.value === level);
    if (!option) return 'text-gray-500 bg-gray-100';

    switch (option.color) {
      case 'green': return 'text-[#3B5CFF] bg-[#3B5CFF]/10';
      case 'blue': return 'text-[#3B5CFF] bg-[#3B5CFF]/10';
      case 'yellow': return 'text-[#3B5CFF] bg-[#3B5CFF]/10';
      case 'gray': return 'text-gray-600 bg-gray-100';
      default: return 'text-gray-500 bg-gray-100';
    }
  };

  const getBlogLevelStrategy = (level: string | null) => {
    const option = BLOG_INDEX_OPTIONS.find(o => o.value === level);
    if (!option) return '';

    if (option.group === 'optimal') return '넓은 지역 키워드(구/시 단위)로 경쟁해보세요!';
    if (option.group === 'sub-high') return '동 단위 키워드로 안정적인 노출을 노려보세요.';
    if (option.group === 'sub-low') return '동 + 세부 키워드 조합(예: 역삼동여자눈썹문신)으로 공략하세요.';
    return '초세부 틈새 키워드(예: 신사동망한눈썹문신)로 집중 공략하세요.';
  };

  if (loading) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-[#3B5CFF]" />
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-4 text-xl font-black text-black">설정</h2>

      <div className="space-y-4">
        {/* 내 정보 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">내 정보</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <p className="mb-1 text-xs text-gray-500">이름</p>
              <input
                type="text"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                onBlur={() => handleSaveProfile({ name: profile.name })}
                placeholder="이름"
                className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-gray-500">상호명</p>
              <input
                type="text"
                value={profile.businessName}
                onChange={(e) => setProfile({ ...profile, businessName: e.target.value })}
                onBlur={() => handleSaveProfile({ businessName: profile.businessName })}
                placeholder="매장/업체명 (선택)"
                className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
              />
            </div>
          </div>
        </div>

        {/* 샵 위치 */}
        <div className="rounded-2xl bg-[#3B5CFF]/5 p-5">
          <label className="mb-2 block text-sm font-medium text-black">샵 위치</label>
          <p className="mb-3 text-xs text-gray-500">키워드 추천에 사용됩니다 (예: 서울시 강남구 신사동)</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={profile.locationCity}
              onChange={(e) => setProfile({ ...profile, locationCity: e.target.value })}
              onBlur={() => handleSaveProfile({ locationCity: profile.locationCity })}
              placeholder="시/도 (예: 서울시)"
              className="rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
            />
            <input
              type="text"
              value={profile.locationDistrict}
              onChange={(e) => setProfile({ ...profile, locationDistrict: e.target.value })}
              onBlur={() => handleSaveProfile({ locationDistrict: profile.locationDistrict })}
              placeholder="구 (예: 강남구)"
              className="rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
            />
            <input
              type="text"
              value={profile.locationNeighborhood}
              onChange={(e) => setProfile({ ...profile, locationNeighborhood: e.target.value })}
              onBlur={() => handleSaveProfile({ locationNeighborhood: profile.locationNeighborhood })}
              placeholder="동 (선택)"
              className="rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
            />
          </div>
          {profile.locationCity && profile.locationNeighborhood && (
            <p className="mt-2 text-xs text-[#3B5CFF]">
              설정된 위치: {profile.locationCity} {profile.locationDistrict} {profile.locationNeighborhood}
            </p>
          )}
        </div>

        {/* 가게 정보 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">가게 정보</label>
          <p className="mb-3 text-xs text-gray-500">한 번 저장하면 글 작성 시 자동으로 입력됩니다</p>
          <div className="mb-3 rounded-lg bg-orange-50 px-3 py-2">
            <p className="text-xs text-orange-600">반영구 업종은 비공개 위험으로 가게 정보가 글에 포함되지 않습니다</p>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <div>
              <p className="mb-1 text-xs text-gray-500">주소</p>
              <input
                type="text"
                value={profile.shopAddress}
                onChange={(e) => setProfile({ ...profile, shopAddress: e.target.value })}
                onBlur={() => handleSaveProfile({ shopAddress: profile.shopAddress })}
                placeholder="예: 서울시 강남구 신사동 123-4 2층"
                className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-gray-500">영업시간</p>
              <input
                type="text"
                value={profile.shopHours}
                onChange={(e) => setProfile({ ...profile, shopHours: e.target.value })}
                onBlur={() => handleSaveProfile({ shopHours: profile.shopHours })}
                placeholder="예: 평일 10:00~20:00, 주말 예약제"
                className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <p className="mb-1 text-xs text-gray-500">연락처</p>
                <input
                  type="text"
                  value={profile.shopPhone}
                  onChange={(e) => setProfile({ ...profile, shopPhone: e.target.value })}
                  onBlur={() => handleSaveProfile({ shopPhone: profile.shopPhone })}
                  placeholder="예: 010-1234-5678"
                  className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
                />
              </div>
              <div>
                <p className="mb-1 text-xs text-gray-500">주차</p>
                <input
                  type="text"
                  value={profile.shopParking}
                  onChange={(e) => setProfile({ ...profile, shopParking: e.target.value })}
                  onBlur={() => handleSaveProfile({ shopParking: profile.shopParking })}
                  placeholder="예: 건물 내 주차 가능, 1시간 무료"
                  className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
                />
              </div>
            </div>
          </div>
          {(profile.shopAddress || profile.shopPhone) && (
            <p className="mt-2 text-xs text-[#3B5CFF]">
              저장된 정보가 글 작성 시 자동으로 적용됩니다
            </p>
          )}
        </div>

        {/* 알림 받을 번호 */}
        <div className="rounded-2xl border border-gray-200 p-5">
          <label className="mb-1 block text-sm font-bold text-black">알림 받을 번호 📱</label>
          <p className="mb-4 text-xs text-gray-500">
            매장 대표번호와 별개로, 원장님이 직접 받으실 번호예요
          </p>
          <input
            type="tel"
            inputMode="numeric"
            value={profile.phone}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            onBlur={() => handleSaveProfile({ phone: profile.phone.replace(/\D/g, '') })}
            placeholder="010-1234-5678"
            className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF]"
          />
          <p className="mt-1.5 text-xs text-gray-400">
            결제 실패, 이용권 만료 같은 중요 안내는 이 번호로 발송됩니다
          </p>

          <label className="mt-3 flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={profile.marketingAgreed}
              onChange={(e) => {
                setProfile({ ...profile, marketingAgreed: e.target.checked });
                handleSaveProfile({ marketingAgreed: e.target.checked });
              }}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#3B5CFF]"
            />
            <span className="text-xs text-gray-500">
              글쓰기 리마인드, 혜택 안내 문자 받기 (선택)
            </span>
          </label>
        </div>

        {/* 원장님 스토리 */}
        <div className="rounded-2xl bg-[#3B5CFF]/5 border border-[#3B5CFF]/20 p-5">
          <label className="mb-1 block text-sm font-bold text-black">원장님 스토리 ✨</label>
          <p className="mb-4 text-xs text-gray-500">
            답변을 작성하면 글에 원장님의 신념과 철학이 자연스럽게 녹아듭니다.<br/>
            필수 아니지만, 채울수록 개성 있는 글이 나와요!
          </p>
          <div className="space-y-4">
            {[
              { key: 'storyMotivation' as const, q: '이 일을 시작하게 된 계기가 뭔가요?', placeholder: '예: 원래 미용에 관심이 많았는데, 반영구를 처음 접하고 완전 빠져버렸어요...' },
              { key: 'storyPriority' as const, q: '시술할 때 가장 중요하게 생각하는 건 뭔가요?', placeholder: '예: 자연스러움이요. 티 안 나게 하는 게 제일 어렵고 제일 중요해요...' },
              { key: 'storyDifference' as const, q: '다른 샵과 다르다고 생각하는 점은?', placeholder: '예: 저는 피부 상태를 먼저 보고 기법을 추천해요. 무조건 비싼 걸 권하지 않아요...' },
              { key: 'storyMessage' as const, q: '고객에게 꼭 해주고 싶은 말이 있다면?', placeholder: '예: 가격만 보지 마세요. 내 얼굴에 하는 투자인데 한번에 제대로...' },
              { key: 'storyReward' as const, q: '이 일을 하면서 가장 보람 느끼는 순간은?', placeholder: '예: 시술 끝나고 거울 보면서 웃으시는 순간이요. 그 표정 보면 다 보람이에요...' },
            ].map(({ key, q, placeholder }) => (
              <div key={key}>
                <p className="mb-1 text-xs font-medium text-[#3B5CFF]">{q}</p>
                <textarea
                  value={profile[key]}
                  onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
                  onBlur={() => handleSaveProfile({ [key]: profile[key] })}
                  placeholder={placeholder}
                  rows={2}
                  className="w-full rounded-xl border-2 border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#3B5CFF] resize-none"
                />
              </div>
            ))}
          </div>
          {(profile.storyMotivation || profile.storyPriority || profile.storyDifference || profile.storyMessage || profile.storyReward) && (
            <p className="mt-3 text-xs text-[#3B5CFF]">✓ 작성한 스토리가 글 생성 시 자동 반영됩니다</p>
          )}
        </div>

        {/* 블로그 정보 */}
        <div className="rounded-2xl bg-black/5 p-5">
          <label className="mb-2 block text-sm font-medium text-black">내 블로그</label>
          <p className="mb-3 text-xs text-gray-500">블로그 지수에 따라 최적의 키워드를 추천해드립니다</p>

          <div className="mb-3">
            <input
              type="url"
              value={profile.blogUrl}
              onChange={(e) => setProfile({ ...profile, blogUrl: e.target.value })}
              onBlur={() => handleSaveProfile({ blogUrl: profile.blogUrl })}
              placeholder="https://blog.naver.com/your-blog-id"
              className="w-full rounded-xl border-2 border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#3B5CFF]"
            />
          </div>

          {/* 블라이 링크 */}
          <div className="mb-3 rounded-lg bg-[#3B5CFF]/5 p-3">
            <p className="mb-2 text-xs text-[#3B5CFF]">블로그 지수를 모르시나요?</p>
            <a
              href="https://blai.co.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-[#3B5CFF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2A45E0]"
            >
              블라이에서 내 블로그 지수 확인하기
              <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          </div>

          {/* 블로그 지수 수동 선택 */}
          <div className="mb-3">
            <label className="mb-2 block text-xs font-medium text-black">블로그 지수 선택 (블라이 기준)</label>

            {/* 최적 그룹 */}
            <div className="mb-2">
              <p className="mb-1 text-[10px] text-[#3B5CFF] font-medium">최적화</p>
              <div className="grid grid-cols-3 gap-1.5">
                {BLOG_INDEX_OPTIONS.filter(o => o.group === 'optimal').map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleSaveProfile({ blogIndexLevel: option.value, blogIndexCheckedAt: new Date().toISOString() })}
                    className={`rounded-lg border-2 px-2 py-1.5 text-xs font-medium transition-all ${
                      profile.blogIndexLevel === option.value
                        ? 'border-[#3B5CFF] bg-[#3B5CFF] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-[#3B5CFF]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 준최 상위 그룹 (5~7) */}
            <div className="mb-2">
              <p className="mb-1 text-[10px] text-[#3B5CFF] font-medium">준최적화 5~7 (동 단위 키워드)</p>
              <div className="grid grid-cols-3 gap-1.5">
                {BLOG_INDEX_OPTIONS.filter(o => o.group === 'sub-high').map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleSaveProfile({ blogIndexLevel: option.value, blogIndexCheckedAt: new Date().toISOString() })}
                    className={`rounded-lg border-2 px-2 py-1.5 text-xs font-medium transition-all ${
                      profile.blogIndexLevel === option.value
                        ? 'border-[#3B5CFF] bg-[#3B5CFF] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-[#3B5CFF]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 준최 하위 그룹 (1~4) */}
            <div className="mb-2">
              <p className="mb-1 text-[10px] text-[#3B5CFF] font-medium">준최적화 1~4 (동+세부 조합)</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {BLOG_INDEX_OPTIONS.filter(o => o.group === 'sub-low').map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleSaveProfile({ blogIndexLevel: option.value, blogIndexCheckedAt: new Date().toISOString() })}
                    className={`rounded-lg border-2 px-2 py-1.5 text-xs font-medium transition-all ${
                      profile.blogIndexLevel === option.value
                        ? 'border-[#3B5CFF] bg-[#3B5CFF] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-[#3B5CFF]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 일반 (구 준최0) */}
            <div>
              <p className="mb-1 text-[10px] text-gray-600 font-medium">일반 (틈새 키워드)</p>
              <div className="grid grid-cols-1 gap-1.5">
                {BLOG_INDEX_OPTIONS.filter(o => o.group === 'general').map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleSaveProfile({ blogIndexLevel: option.value, blogIndexCheckedAt: new Date().toISOString() })}
                    className={`rounded-lg border-2 px-2 py-1.5 text-xs font-medium transition-all ${
                      profile.blogIndexLevel === option.value
                        ? 'border-[#3B5CFF] bg-[#3B5CFF] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-[#3B5CFF]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 블로그 지수 결과 */}
          {profile.blogIndexLevel && (
            <div className={`rounded-lg p-3 ${getBlogLevelColor(profile.blogIndexLevel)}`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium">선택된 지수: </span>
                  <span className="text-sm font-semibold">{getBlogLevelText(profile.blogIndexLevel)}</span>
                </div>
                {profile.blogIndexCheckedAt && (
                  <span className="text-[10px] opacity-70">
                    {new Date(profile.blogIndexCheckedAt).toLocaleDateString('ko-KR')} 설정
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] opacity-80">
                {getBlogLevelStrategy(profile.blogIndexLevel)}
              </p>
            </div>
          )}
        </div>

        {/* 기본 업종 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">기본 업종</label>
          <p className="mb-3 text-xs text-gray-500">글 작성 시 자동으로 선택됩니다</p>
          <select
            value={settings.defaultBusinessCategory || ''}
            onChange={(e) =>
              handleSaveSettings({ ...settings, defaultBusinessCategory: e.target.value || null })
            }
            className="w-full rounded-xl border-2 border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#3B5CFF]"
          >
            <option value="">선택 안 함</option>
            {BUSINESS_CATEGORIES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.icon} {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* 구독 관리 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">구독 관리</label>

          {subscription && subscription.status === 'active' ? (
            <div className="space-y-3">
              <div className="rounded-lg bg-green-50 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs text-green-600">현재 플랜</span>
                    <p className="text-sm font-semibold text-green-800">{subscription.plan_name}</p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700">
                    구독 중
                  </span>
                </div>
                <div className="mt-2 text-xs text-green-700">
                  <p>결제 금액: {subscription.price.toLocaleString()}원/월</p>
                  {subscription.next_billing_at && (
                    <p>다음 결제일: {new Date(subscription.next_billing_at).toLocaleDateString('ko-KR')}</p>
                  )}
                  {subscription.card_company && subscription.card_number && (
                    <p>결제 수단: {subscription.card_company} {subscription.card_number}</p>
                  )}
                </div>
                {subscription.status === 'active' && subscription.price > 0 && (
                  <Link
                    href="/subscribe#payment-card"
                    className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-green-300 bg-white px-3 text-xs font-bold text-green-800 hover:bg-green-100"
                  >
                    결제 카드 변경
                  </Link>
                )}
              </div>

              {/* 업그레이드 (일반 → 반영구) */}
              {subscription.plan_id === 'pro_general' && !showUpgradeConfirm && (
                <button
                  onClick={async () => {
                    setUpgradeLoading(true);
                    try {
                      const res = await fetch('/api/payments/upgrade');
                      const data = await res.json();
                      if (!res.ok) {
                        showToast(data.error || '정보를 불러오지 못했어요');
                        return;
                      }
                      setUpgradeInfo({ amount: data.amount, remainingDays: data.remainingDays });
                      setShowUpgradeConfirm(true);
                    } finally {
                      setUpgradeLoading(false);
                    }
                  }}
                  disabled={upgradeLoading}
                  className="w-full rounded-lg bg-[#3B5CFF] py-2.5 text-xs font-bold text-white hover:bg-[#2A45E0] disabled:opacity-50"
                >
                  {upgradeLoading ? '계산 중...' : '⭐ 프로 (반영구)로 업그레이드'}
                </button>
              )}

              {subscription.plan_id === 'pro_general' && showUpgradeConfirm && upgradeInfo && (
                <div className="rounded-lg bg-blue-50 p-4 space-y-3 border border-blue-200">
                  <div>
                    <p className="text-sm font-bold text-blue-900 mb-2">프로 (반영구)로 업그레이드</p>
                    <div className="space-y-1 text-xs text-blue-800">
                      <p>• 현재: 프로 (일반) ₩9,900/월</p>
                      <p>• 변경 후: 프로 (반영구) ₩12,900/월</p>
                      <p>• 남은 일수: {upgradeInfo.remainingDays}일</p>
                      <p className="pt-1 font-bold">
                        {upgradeInfo.amount > 0
                          ? `→ 오늘 차액 ${upgradeInfo.amount.toLocaleString()}원 결제`
                          : '→ 남은 기간이 짧아 차액 결제 없이 승격됩니다'}
                      </p>
                      <p className="text-blue-600">다음 결제일부터 ₩12,900/월로 자동 결제</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        setUpgrading(true);
                        try {
                          const res = await fetch('/api/payments/upgrade', { method: 'POST' });
                          const data = await res.json();
                          if (res.ok) {
                            setSubscription({
                              ...subscription,
                              plan_id: 'pro_permanent',
                              plan_name: '프로 (반영구)',
                              price: 12900,
                            });
                            showToast(data.message || '업그레이드 완료!');
                            setShowUpgradeConfirm(false);
                            setUpgradeInfo(null);
                          } else {
                            showToast(data.error || '업그레이드 실패');
                          }
                        } finally {
                          setUpgrading(false);
                        }
                      }}
                      disabled={upgrading}
                      className="flex-1 rounded-lg bg-[#3B5CFF] py-2 text-xs font-bold text-white hover:bg-[#2A45E0] disabled:opacity-50"
                    >
                      {upgrading ? '결제 중...' : '결제하고 업그레이드'}
                    </button>
                    <button
                      onClick={() => {
                        setShowUpgradeConfirm(false);
                        setUpgradeInfo(null);
                      }}
                      className="rounded-lg bg-white border border-gray-200 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      취소
                    </button>
                  </div>
                </div>
              )}

              {!showCancelConfirm ? (
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  className="text-xs text-gray-500 hover:text-red-600 underline"
                >
                  구독 취소하기
                </button>
              ) : (
                <div className="rounded-lg bg-red-50 p-4 space-y-3">
                  <div>
                    <p className="text-sm font-bold text-red-700 mb-1">정말 구독을 취소하시겠어요?</p>
                    <p className="text-xs text-red-600">
                      취소해도 다음 결제일까지는 정상 이용 가능해요. 회원 정보와 저장한 글은 유지됩니다.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-700 mb-2">취소 사유를 알려주세요 <span className="text-red-500">*</span></p>
                    <div className="space-y-1.5">
                      {[
                        '효과를 잘 모르겠어요',
                        '가격이 부담돼요',
                        '자주 사용하지 않아요',
                        '글 품질이 만족스럽지 않아요',
                        '네이버 상위노출이 안 돼요',
                        '잠시 쉬려고요',
                        '다른 서비스를 이용하게 됐어요',
                        '기타',
                      ].map((reason) => (
                        <label
                          key={reason}
                          className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs ${
                            cancelReason === reason
                              ? 'bg-red-100 border border-red-300'
                              : 'bg-white border border-gray-200 hover:border-red-200'
                          }`}
                        >
                          <input
                            type="radio"
                            name="cancelReason"
                            value={reason}
                            checked={cancelReason === reason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            className="accent-red-500"
                          />
                          <span className="text-gray-700">{reason}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  {cancelReason === '기타' && (
                    <textarea
                      value={cancelReasonOther}
                      onChange={(e) => setCancelReasonOther(e.target.value)}
                      placeholder="자세한 이유를 알려주세요 (선택)"
                      rows={2}
                      className="w-full rounded-lg border border-gray-200 p-2 text-xs outline-none focus:border-red-300 resize-none"
                    />
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={async () => {
                        if (!cancelReason) {
                          showToast('취소 사유를 선택해주세요');
                          return;
                        }
                        setCancelling(true);
                        const finalReason = cancelReason === '기타' && cancelReasonOther.trim()
                          ? `기타: ${cancelReasonOther.trim()}`
                          : cancelReason;
                        const res = await fetch('/api/payments/cancel', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ reason: finalReason }),
                        });
                        setCancelling(false);
                        if (res.ok) {
                          setSubscription({ ...subscription, status: 'cancelled' });
                          setShowCancelConfirm(false);
                          setCancelReason('');
                          setCancelReasonOther('');
                          showToast('구독이 취소되었습니다');
                        } else {
                          showToast('구독 취소에 실패했습니다');
                        }
                      }}
                      disabled={cancelling || !cancelReason}
                      className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      {cancelling ? '처리 중...' : '취소 확인'}
                    </button>
                    <button
                      onClick={() => {
                        setShowCancelConfirm(false);
                        setCancelReason('');
                        setCancelReasonOther('');
                      }}
                      className="rounded-lg bg-white border border-gray-200 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      돌아가기
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : subscription && subscription.status === 'cancelled' ? (
            <div className="space-y-3">
              <div className="rounded-lg bg-yellow-50 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs text-yellow-600">이전 플랜</span>
                    <p className="text-sm font-semibold text-yellow-800">{subscription.plan_name}</p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-700">
                    취소됨
                  </span>
                </div>
                {subscription.next_billing_at && (
                  <p className="mt-2 text-xs text-yellow-700">
                    {new Date(subscription.next_billing_at).toLocaleDateString('ko-KR')}까지 이용 가능
                  </p>
                )}
              </div>

              {/* 취소했지만 만료 전 + 일반 플랜 → 재활성화 + 업그레이드 옵션 */}
              {subscription.plan_id === 'pro_general' &&
                subscription.next_billing_at &&
                new Date(subscription.next_billing_at) > new Date() &&
                !showUpgradeConfirm && (
                <button
                  onClick={async () => {
                    setUpgradeLoading(true);
                    try {
                      const res = await fetch('/api/payments/upgrade');
                      const data = await res.json();
                      if (!res.ok) {
                        showToast(data.error || '정보를 불러오지 못했어요');
                        return;
                      }
                      setUpgradeInfo({ amount: data.amount, remainingDays: data.remainingDays });
                      setShowUpgradeConfirm(true);
                    } finally {
                      setUpgradeLoading(false);
                    }
                  }}
                  disabled={upgradeLoading}
                  className="w-full rounded-lg bg-[#3B5CFF] py-2.5 text-xs font-bold text-white hover:bg-[#2A45E0] disabled:opacity-50"
                >
                  {upgradeLoading ? '계산 중...' : '⭐ 재활성화 + 프로 (반영구)로 업그레이드'}
                </button>
              )}

              {subscription.plan_id === 'pro_general' && showUpgradeConfirm && upgradeInfo && (
                <div className="rounded-lg bg-blue-50 p-4 space-y-3 border border-blue-200">
                  <div>
                    <p className="text-sm font-bold text-blue-900 mb-2">재활성화 + 프로 (반영구) 업그레이드</p>
                    <div className="space-y-1 text-xs text-blue-800">
                      <p>• 취소 상태 → 즉시 재활성화</p>
                      <p>• 프로 (일반) → 프로 (반영구)로 변경</p>
                      <p>• 남은 일수: {upgradeInfo.remainingDays}일</p>
                      <p className="pt-1 font-bold">
                        {upgradeInfo.amount > 0
                          ? `→ 오늘 차액 ${upgradeInfo.amount.toLocaleString()}원 결제`
                          : '→ 남은 기간이 짧아 차액 결제 없이 처리됩니다'}
                      </p>
                      <p className="text-blue-600">다음 결제일부터 ₩12,900/월로 자동 결제</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        setUpgrading(true);
                        try {
                          const res = await fetch('/api/payments/upgrade', { method: 'POST' });
                          const data = await res.json();
                          if (res.ok) {
                            setSubscription({
                              ...subscription,
                              status: 'active',
                              plan_id: 'pro_permanent',
                              plan_name: '프로 (반영구)',
                              price: 12900,
                            });
                            showToast(data.message || '업그레이드 완료!');
                            setShowUpgradeConfirm(false);
                            setUpgradeInfo(null);
                          } else {
                            showToast(data.error || '업그레이드 실패');
                          }
                        } finally {
                          setUpgrading(false);
                        }
                      }}
                      disabled={upgrading}
                      className="flex-1 rounded-lg bg-[#3B5CFF] py-2 text-xs font-bold text-white hover:bg-[#2A45E0] disabled:opacity-50"
                    >
                      {upgrading ? '결제 중...' : '결제하고 업그레이드'}
                    </button>
                    <button
                      onClick={() => {
                        setShowUpgradeConfirm(false);
                        setUpgradeInfo(null);
                      }}
                      className="rounded-lg bg-white border border-gray-200 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      취소
                    </button>
                  </div>
                </div>
              )}

              <Link
                href="/subscribe"
                className="block w-full rounded-full bg-[#3B5CFF] py-2.5 text-center text-xs font-bold text-white hover:bg-[#2A45E0]"
              >
                다시 구독하기
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg bg-[#F5F5F5] p-3">
                <p className="text-sm text-gray-600">현재 무료 플랜을 사용 중입니다.</p>
                <p className="mt-1 text-xs text-gray-500">프로 플랜으로 업그레이드하면 무제한으로 글을 생성할 수 있습니다.</p>
              </div>
              <Link
                href="/subscribe"
                className="block w-full rounded-full bg-[#3B5CFF] py-2.5 text-center text-xs font-bold text-white hover:bg-[#2A45E0]"
              >
                프로 플랜 시작하기
              </Link>
            </div>
          )}
        </div>

        {/* 데이터 관리 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">데이터 관리</label>
          <div className="space-y-3">
            {!showClearConfirm ? (
              <button
                onClick={() => setShowClearConfirm(true)}
                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                히스토리 전체 삭제
              </button>
            ) : (
              <div className="rounded-lg bg-red-50 p-3">
                <p className="mb-2 text-xs text-red-700">정말 모든 히스토리를 삭제하시겠습니까?</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleClearHistory}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                  >
                    삭제
                  </button>
                  <button
                    onClick={() => setShowClearConfirm(false)}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
                  >
                    취소
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 회원 탈퇴 */}
        <div className="rounded-2xl bg-[#F5F5F5] p-5">
          <label className="mb-2 block text-sm font-medium text-black">회원 탈퇴</label>
          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="text-xs text-gray-400 hover:text-red-500 underline"
            >
              회원 탈퇴하기
            </button>
          ) : (
            <div className="rounded-lg bg-red-50 p-3">
              <p className="mb-1 text-xs font-medium text-red-700">정말 탈퇴하시겠습니까?</p>
              <p className="mb-3 text-xs text-red-600">모든 데이터(프로필, 히스토리, 설정)가 삭제되며 복구할 수 없습니다.</p>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      const res = await fetch('/api/delete-account', { method: 'POST' });
                      if (res.ok) {
                        const supabase = createClient();
                        await supabase.auth.signOut();
                        router.push('/login');
                      } else {
                        showToast('탈퇴 처리에 실패했습니다');
                      }
                    } catch {
                      showToast('오류가 발생했습니다');
                    }
                    setDeleting(false);
                  }}
                  disabled={deleting}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleting ? '처리 중...' : '탈퇴 확인'}
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
                >
                  돌아가기
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 저장하고 글쓰기 버튼 */}
        <button
          onClick={() => router.push('/write')}
          className="w-full rounded-full bg-[#3B5CFF] py-3 text-sm font-bold text-white hover:bg-[#2A45E0] transition-colors"
        >
          저장하고 글쓰기
        </button>
      </div>

      {/* 토스트 */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black px-4 py-2.5 text-sm font-bold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
