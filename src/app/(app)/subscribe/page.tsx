'use client';

import { useEffect, useState } from 'react';
import { loadTossPayments } from '@tosspayments/tosspayments-sdk';
import { createClient } from '@/lib/supabase/client';
const VALID_COUPONS: Record<string, { description: string; firstMonthFree: boolean; discountPercent: number }> = {
  EAZY10: { description: '첫 달 무료 + 평생 10% 할인', firstMonthFree: true, discountPercent: 10 },
};

interface Plan {
  id: string;
  name: string;
  price: number;
  originalPrice: number;
  description: string;
  features: string[];
  badge?: string;
}

const PLANS: Plan[] = [
  {
    id: 'pro_permanent',
    name: '프로 (반영구)',
    price: 19900,
    originalPrice: 19900,
    description: '반영구 포함 외 타업종 글 가능',
    badge: '반영구 업종',
    features: [
      '무제한 글 생성',
      '반영구 특화 글 구조 10종+',
      '무제한 히스토리',
      'SEO 최적화 글쓰기',
      '업종 맞춤 키워드 추천',
      '우선 고객 지원',
    ],
  },
  {
    id: 'pro_general',
    name: '프로 (일반)',
    price: 15900,
    originalPrice: 15900,
    description: '반영구 제외 업종 가능',
    badge: '일반 업종',
    features: [
      '무제한 블로그 글 생성',
      '인스타 캡션 무제한 (포함)',
      '범용 글 구조 8종+',
      '무제한 히스토리',
      'SEO 최적화 글쓰기',
      '업종 맞춤 키워드 추천',
    ],
  },
  {
    id: 'caption_only',
    name: '인스타 캡션 단독',
    price: 2900,
    originalPrice: 4900,
    description: '인스타 캡션만 가볍게',
    badge: '캡션 전용',
    features: [
      '인스타 캡션 무제한 생성',
      '5가지 캡션 스타일',
      '다국어 자동 번역 (영/일/중)',
      '뷰티샵 원장 무드 적용',
    ],
  },
];

// 프로 (반영구)에도 인스타 포함 안내 추가
PLANS[0].features = [
  '무제한 블로그 글 생성',
  '인스타 캡션 무제한 (포함)',
  '반영구 특화 글 구조 10종+',
  '무제한 히스토리',
  'SEO 최적화 글쓰기',
  '업종 맞춤 키워드 추천',
];

const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY || '';

export default function SubscribePage() {
  const [card, setCard] = useState<{ customerKey: string; company: string | null; number: string | null; paymentFailed?: boolean; amount?: number } | null>(null);
  const [cardError, setCardError] = useState('');
  const [changingCard, setChangingCard] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [promoData, setPromoData] = useState<{ remaining: number; isPromoOpen: boolean; hasPersonalPrice?: boolean; prices: Record<string, number>; originalPrices: Record<string, number> } | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const getUser = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUser({ id: user.id, email: user.email || '' });
      }
    };
    getUser();

    fetch('/api/payments/change-card')
      .then(async res => {
        if (!res.ok) throw new Error();
        setCard((await res.json()).card);
      })
      .catch(() => setCardError('등록된 결제 수단을 불러오지 못했습니다.'));

    // 프로모션 카운트 가져오기
    fetch('/api/promo-count')
      .then(res => { if (!res.ok) throw new Error('가격 정보를 불러오지 못했습니다.'); return res.json(); })
      .then(data => setPromoData(data))
      .catch(() => setError('가격 정보를 불러오지 못했습니다. 새로고침 후 다시 시도해주세요.'));
  }, []);

  // 프로모션 가격 적용된 플랜
  const displayPlans = PLANS.map(plan => {
    if (!promoData) return plan;
    return {
      ...plan,
      price: promoData.prices[plan.id] ?? plan.price,
      originalPrice: promoData.originalPrices[plan.id] ?? plan.originalPrice,
    };
  });

  const getDisplayPrice = (price: number) => price;

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    setCouponMsg(null);
    try {
      const res = await fetch('/api/redeem-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponMsg({ type: 'error', text: data.error || '쿠폰 등록에 실패했어요.' });
      } else {
        setCouponMsg({ type: 'success', text: '🎉 이용권 활성화 완료! 잠시 후 이동합니다...' });
        setTimeout(() => { window.location.href = '/write'; }, 1500);
      }
    } catch {
      setCouponMsg({ type: 'error', text: '네트워크 오류가 발생했어요.' });
    } finally {
      setCouponLoading(false);
    }
  };

  const handleChangeCard = async () => {
    if (!card || changingCard) return;
    if (!clientKey) {
      setCardError('카드 변경을 시작할 수 없습니다.');
      return;
    }

    setChangingCard(true);
    setCardError('');
    try {
      const tossPayments = await loadTossPayments(clientKey);
      await tossPayments.payment({ customerKey: card.customerKey }).requestBillingAuth({
        method: 'CARD',
        successUrl: `${window.location.origin}/subscribe/success?flow=change-card`,
        failUrl: `${window.location.origin}/subscribe/fail?flow=change-card`,
      });
    } catch {
      setCardError('카드 인증을 시작하지 못했습니다. 다시 시도해주세요.');
      setChangingCard(false);
    }
  };

  const handlePayment = async () => {
    if (changingCard || !selectedPlan || !user || !clientKey) return;

    if (!promoData) { setError('가격 정보를 확인한 후 다시 시도해주세요.'); return; }
    const currentPrice = promoData.prices[selectedPlan.id];
    if (selectedPlan.price !== currentPrice) { setSelectedPlan({...selectedPlan,price:currentPrice}); setError('적용 가격이 변경되었습니다. 표시된 금액을 확인하고 다시 결제해주세요.'); return; }
    setIsLoading(true);
    setError(null);

    try {
      const tossPayments = await loadTossPayments(clientKey);
      const customerKey = `customer_${user.id}`;
      const payment = tossPayments.payment({ customerKey });

      // 자동결제(빌링) 카드 등록 요청
      await payment.requestBillingAuth({
        method: 'CARD',
        successUrl: `${window.location.origin}/subscribe/success?planId=${selectedPlan.id}`,
        failUrl: `${window.location.origin}/subscribe/fail`,
        customerEmail: user.email,
        customerName: user.email.split('@')[0],
      });
    } catch (err) {
      console.error('결제 요청 실패:', err);
      setError(err instanceof Error ? err.message : '결제 요청에 실패했습니다.');
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <div className="text-center mb-10">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">구독 플랜 선택</h1>
        <p className="text-gray-600">업종에 맞는 플랜을 선택하고 결제를 진행하세요</p>
      </div>

      {(card || cardError) && (
        <section id="payment-card" className="mb-8 rounded-xl border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-900">자동결제 카드</h2>
          {card?.paymentFailed && (
            <p className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              등록된 카드로 자동결제가 되지 않아 구독이 멈췄어요. 카드를 바꾸면 {card.amount?.toLocaleString()}원이 바로 결제되고, 기존 가격 그대로 다시 이용할 수 있어요.
            </p>
          )}
          {card && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-gray-600">{card.number || card.company || '등록된 카드'}</p>
              <button type="button" onClick={handleChangeCard} disabled={changingCard || isLoading}
                className="rounded-full bg-[#3B5CFF] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                {changingCard ? '카드 인증 요청 중…' : card.paymentFailed ? '카드 바꾸고 다시 결제' : '카드 변경'}
              </button>
            </div>
          )}
          {cardError && <p role="alert" className="mt-2 text-sm text-red-600">{cardError}</p>}
        </section>
      )}

      {/* 얼리버드 한정 프로모션 배너 */}
      {promoData && promoData.isPromoOpen && (
        <div className="bg-yellow-400 border-y-4 border-black -mx-4 px-4 py-5 mb-8">
          <div className="max-w-3xl mx-auto text-center">
            <span className="inline-block bg-black text-yellow-400 text-xs font-black px-3 py-1 rounded-full mb-2">
              🔥 한정 프로모션
            </span>
            <p className="text-lg sm:text-2xl font-black text-black">
              앞으로 <span className="bg-black text-yellow-400 px-2">{promoData.remaining}명</span> 만 이 가격!
            </p>
            <p className="text-xs sm:text-sm text-black/70 mt-1 font-medium">
              100명 한정 얼리버드 할인 · 12개월간 가격 유지
            </p>
          </div>
        </div>
      )}
      {promoData?.hasPersonalPrice && <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 mb-6 text-sm text-blue-900">기존 고객 재구독 요금이 적용되었습니다. 선택한 플랜에 표시된 월 요금으로 새 카드 등록과 결제를 진행해주세요. 이후 자동결제도 이 구독 금액을 기준으로 진행됩니다.</div>}
      {promoData && !promoData.isPromoOpen && !promoData.hasPersonalPrice && (
        <div className="bg-gray-100 border border-gray-300 rounded-xl py-3 mb-8 text-center">
          <p className="text-sm text-gray-600">한정 프로모션이 마감되었습니다 · 정상가로 표시됩니다</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {displayPlans.map((plan) => (
          <button
            key={plan.id}
            onClick={() => setSelectedPlan(plan)}
            className={[
              'relative text-left rounded-2xl border-none p-6 transition-all',
              selectedPlan?.id === plan.id
                ? 'bg-[#3B5CFF] text-white shadow-xl'
                : 'bg-[#F5F5F5] hover:bg-gray-200',
            ].join(' ')}
          >
            {plan.badge && (
              <span className="absolute -top-3 left-4 inline-block rounded-full px-3 py-1 text-xs font-black text-black bg-white shadow-md">
                {plan.badge}
              </span>
            )}
            <div className="mb-4">
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              <p className="text-sm opacity-60 mt-1">{plan.description}</p>
            </div>
            <div className="mb-4">
              <p className={`text-sm line-through ${selectedPlan?.id === plan.id ? 'text-white/40' : 'text-gray-400'}`}>{plan.originalPrice.toLocaleString()}원</p>
              <span className="text-3xl font-black">{plan.price.toLocaleString()}원</span>
              <span className="opacity-60">/월</span>
              <p className={`text-xs font-bold mt-1 ${selectedPlan?.id === plan.id ? 'text-yellow-300' : 'text-yellow-500'}`}>한 달간 할인 중</p>
            </div>
            <ul className="space-y-2">
              {plan.features.map((feature, idx) => (
                <li key={idx} className="flex items-center gap-2 text-sm">
                  <svg className="w-4 h-4 text-[#3B5CFF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>
            {selectedPlan?.id === plan.id && (
              <div className="absolute top-4 right-4">
                <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                  <svg className="w-4 h-4 text-[#3B5CFF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
            )}
          </button>
        ))}
      </div>

      {selectedPlan && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
          {error && (
            <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">
              <p className="font-medium">오류 발생</p>
              <p>{error}</p>
            </div>
          )}

          <div className="mb-4 rounded-lg bg-gray-50 p-4">
            <div className="flex justify-between items-center">
              <div>
                <p className="font-medium text-gray-900">{selectedPlan.name}</p>
                <p className="text-sm text-gray-500">월 정기 구독</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-gray-900">
                  {getDisplayPrice(selectedPlan.price).toLocaleString()}원
                </p>
              </div>
            </div>
          </div>

          {/* 쿠폰 입력 */}
          <div className="mb-4 rounded-lg border border-[#3B5CFF]/30 bg-[#3B5CFF]/5 p-4">
            <p className="mb-2 text-sm font-bold text-[#3B5CFF]">🎁 쿠폰 코드가 있으신가요?</p>
            <p className="mb-3 text-xs text-gray-600">강의/이벤트 참여로 받은 쿠폰이 있다면 결제 없이 바로 활성화돼요.</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponMsg(null); }}
                placeholder="쿠폰 코드 입력"
                autoCapitalize="characters"
                className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#3B5CFF]"
              />
              <button
                onClick={handleApplyCoupon}
                disabled={couponLoading || !couponCode.trim() || !user}
                className="rounded-lg bg-[#3B5CFF] px-4 py-2 text-sm font-bold text-white hover:bg-[#2A45E0] disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {couponLoading ? '확인 중...' : '쿠폰 적용'}
              </button>
            </div>
            {couponMsg && (
              <p className={`mt-2 text-xs font-bold ${couponMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>
                {couponMsg.text}
              </p>
            )}
            {!user && (
              <p className="mt-2 text-xs text-gray-500">로그인 후 쿠폰 등록 가능해요</p>
            )}
          </div>

          <button
            onClick={handlePayment}
            disabled={isLoading || !user}
            className={[
              'w-full py-3 font-bold transition-colors rounded-full',
              !isLoading && user
                ? 'bg-[#3B5CFF] text-white hover:bg-[#2A45E0]'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed',
            ].join(' ')}
          >
            {isLoading ? '결제 페이지로 이동 중...' : `${getDisplayPrice(selectedPlan.price).toLocaleString()}원 결제하기`}
          </button>
          {!user && <p className="mt-2 text-center text-sm text-gray-500">로그인이 필요합니다</p>}
        </div>
      )}

      <div className="bg-black rounded-2xl p-4 text-sm text-white">
        <h3 className="font-medium text-white mb-2">결제 안내</h3>
        <ul className="space-y-1">
          <li>• 월 정기결제로 진행되며, 매월 결제일에 자동 결제됩니다.</li>
          <li>• 결제일로부터 7일 이내 서비스 미사용 시 전액 환불 가능합니다.</li>
          <li>• 구독 취소는 설정 페이지에서 언제든 가능합니다.</li>
        </ul>
      </div>
    </div>
  );
}
