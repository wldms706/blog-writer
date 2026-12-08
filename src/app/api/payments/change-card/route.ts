import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

async function getSubscription() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const { data: subscription, error } = await admin.from('subscriptions')
    .select('id, billing_key, customer_key, card_company, card_number')
    .eq('user_id', user.id)
    .eq('status', 'active')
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

function failure(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function GET() {
  try {
    const account = await getSubscription();
    if (!account) return failure('로그인이 필요합니다.', 401);
    const sub = account.subscription;
    return NextResponse.json({
      card: sub ? { customerKey: sub.customer_key, company: sub.card_company, number: maskedNumber(sub.card_number) } : null,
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

    // 구독 상태와 기존 키가 조회 이후 바뀌었으면 새 키로 덮어쓰지 않는다.
    const { data: updated, error } = await admin.from('subscriptions')
      .update({
        billing_key: billing.billingKey,
        card_company: billing.card?.issuerCode || billing.cardCompany || null,
        card_number: maskedNumber(billing.card?.number ?? billing.cardNumber),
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
