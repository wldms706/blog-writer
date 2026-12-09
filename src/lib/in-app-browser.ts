// 카카오톡·인스타그램 등 앱 안의 브라우저에서는 구글이 로그인을 막는다 (403 disallowed_useragent).
// 구글 로그인 전에 이 함수로 바깥 브라우저(크롬·사파리)로 넘긴다.

const IN_APP_PATTERN = /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|NAVER\(inapp|DaumApps|Line\/|everytimeApp|Whale\/.*inapp|; wv\)/i;

export function isInAppBrowser(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  return IN_APP_PATTERN.test(userAgent);
}

/**
 * 바깥 브라우저로 현재 페이지를 연다.
 * - 'none': 앱 안 브라우저가 아님 → 그대로 진행
 * - 'redirected': 바깥 브라우저로 넘기는 중
 * - 'manual': 자동으로 넘길 수 없음 (아이폰 인스타 등) → 사용자에게 안내 필요
 */
export function openInExternalBrowser(url = window.location.href): 'none' | 'redirected' | 'manual' {
  const ua = navigator.userAgent;
  if (!isInAppBrowser(ua)) return 'none';

  if (/KAKAOTALK/i.test(ua)) {
    window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    return 'redirected';
  }

  if (/Line\//i.test(ua)) {
    const next = new URL(url);
    next.searchParams.set('openExternalBrowser', '1');
    window.location.href = next.toString();
    return 'redirected';
  }

  if (/Android/i.test(ua)) {
    const target = new URL(url);
    window.location.href = `intent://${target.host}${target.pathname}${target.search}#Intent;scheme=https;package=com.android.chrome;end`;
    return 'redirected';
  }

  return 'manual';
}
