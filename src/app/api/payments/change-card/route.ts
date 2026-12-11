import { NextRequest, NextResponse } from 'next/server';
import { nanoid } from 'nanoid';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

async function getSubscription() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const { data: subscription, error } = await admin.from('subscriptions')
    .select('id, status, price, discount_percent, plan_id, plan_name, billing_key, customer_key, card_company, card_number')
    .eq('user_id', user.id)
    // 결제가 3번 실패해 멈춘 구독도 카드를 바꾸면 바로 결제하고 기존 가격으로 되살린다.
    .in('status', ['active', 'payment_failed'])
    .gt('price', 0)
    .not('billing_key', 'is', null)
    .not('customer_key', 'is', null)
    .maybeSingle();
  if (error) throw error;
  return { admin, user, subscription };
}

function maskedNumber(value: unknown) {
  if (typeof value !== 'string') return null;
  const compact = value.replace(/[\s-]/g, '');
  if (/^\d{12,19}$/.test(compact)) return `•••• ${compact.slice(-4)}`;
  return /^[\d*•]+$/.test(compact) && /[*•]/.test(compact) ? value : null;
}

function chargeAmount(sub: { price: number; discount_percent: number | null }) {
  const discount = sub.discount_percent || 0;
  return discount > 0 ? Math.round(sub.price * (1 - discount / 100)) : sub.price;
}

function failure(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function GET() {
  try {
    const account = await getSubscription();
    if (!account) return failure('로그인이 필요합니다.', 401);
    const sub = account.subscription;
    return NextResponse.json({
      card: sub ? {
        customerKey: sub.customer_key,
        company: sub.card_company,
        number: maskedNumber(sub.card_number),
        paymentFailed: sub.status === 'payment_failed',
        amount: chargeAmount(sub),
      } : null,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('등록된 결제 수단을 불러오지 못했습니다.', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { authKey, customerKey } = (await request.json().catch(() => null)) ?? {};
    if (typeof authKey !== 'string' || !authKey.trim() || authKey.length > 300 || typeof customerKey !== 'string') {
      return failure('카드 인증 정보가 올바르지 않습니다.', 400);
    }

    const account = await getSubscription();
    if (!account) return failure('로그인이 필요합니다.', 401);
    const { admin, user, subscription } = account;
    if (!subscription) return failure('카드를 변경할 수 있는 자동결제 구독이 없습니다.', 409);
    if (customerKey !== subscription.customer_key) return failure('카드 인증 정보가 현재 구독과 일치하지 않습니다.', 400);

    const secretKey = process.env.TOSS_SECRET_KEY;
    if (!secretKey) return failure('카드 변경을 시작할 수 없습니다.', 500);
    const response = await fetch('https://api.tosspayments.com/v1/billing/authorizations/issue', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ authKey, customerKey }),
    });
    if (!response.ok) return failure('새 카드 인증에 실패했습니다. 다시 시도해주세요.', 400);
    const billing = await response.json();
    if (typeof billing.billingKey !== 'string' || !billing.billingKey || billing.customerKey !== customerKey) {
      return failure('새 카드 등록 정보를 확인하지 못했습니다.', 502);
    }
    const newCard = {
      billing_key: billing.billingKey,
      card_company: billing.card?.issuerCode || billing.cardCompany || null,
      card_number: maskedNumber(billing.card?.number ?? billing.cardNumber),
    };

    if (subscription.status === 'payment_failed') {
      // 밀린 한 달 요금을 새 카드로 바로 결제한다. 가격은 구독에 저장된 기존 가격 그대로.
      const amount = chargeAmount(subscription);
      const orderId = `billing_${nanoid()}`;
      const chargeRes = await fetch(`https://api.tosspayments.com/v1/billing/${billing.billingKey}`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `restore_${subscription.id}_${billing.billingKey}`.slice(0, 300),
        },
        body: JSON.stringify({
          customerKey,
          amount,
          orderId,
          orderName: `블로그라이터 ${subscription.plan_name} 월 구독${subscription.discount_percent ? ` (${subscription.discount_percent}% 할인)` : ''}`,
        }),
      });
      const charge = await chargeRes.json().catch(() => ({}));
      if (!chargeRes.ok) {
        const reason = typeof charge?.message === 'string' ? ` (${charge.message})` : '';
        return failure(`새 카드로 결제하지 못했습니다${reason}. 다른 카드로 다시 시도해주세요.`, 402);
      }

      const now = new Date();
      const nextBilling = new Date(now);
      nextBilling.setMonth(nextBilling.getMonth() + 1);
      const { data: restored, error: restoreError } = await admin.from('subscriptions')
        .update({
          ...newCard,
          status: 'active',
          retry_count: 0,
          payment_key: charge.paymentKey ?? null,
          order_id: orderId,
          next_billing_at: nextBilling.toISOString(),
          cancelled_at: null,
          updated_at: now.toISOString(),
        })
        .eq('id', subscription.id)
        .eq('user_id', user.id)
        .eq('status', 'payment_failed')
        .select('id')
        .maybeSingle();
      if (restoreError || !restored) {
        console.error('[카드 변경 치명적 오류] 결제는 됐지만 구독 복구 실패:', { userId: user.id, orderId, restoreError });
        return failure('결제는 완료됐지만 구독 복구 확인이 늦어지고 있어요. 고객센터로 알려주시면 바로 처리해드릴게요.', 500);
      }
      const { error: profileError } = await admin.from('profiles')
        .update({ plan: 'paid', plan_type: subscription.plan_id, updated_at: now.toISOString() })
        .eq('id', user.id);
      if (profileError) console.error('[카드 변경] 프로필 복구 실패:', { userId: user.id, profileError });
      return NextResponse.json({ success: true, restored: true, amount });
    }

    // 구독 상태와 기존 키가 조회 이후 바뀌었으면 새 키로 덮어쓰지 않는다.
    const { data: updated, error } = await admin.from('subscriptions')
      .update({
        ...newCard,
        // 새 카드로 바꾸면 결제 실패 횟수를 초기화해 다음 크론에서 새 카드로 다시 시도한다.
        retry_count: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscription.id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .eq('customer_key', customerKey)
      .eq('billing_key', subscription.billing_key)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!updated) return failure('구독 정보가 변경되었습니다. 구독 페이지에서 다시 시도해주세요.', 409);
    return NextResponse.json({ success: true });
  } catch {
    return failure('카드 변경 결과를 확인하지 못했습니다. 구독 페이지에서 등록된 카드를 확인해주세요.', 500);
  }
}
