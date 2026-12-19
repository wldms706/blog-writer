// 블로그라이터 — 네이버 블로그 채우기 (service worker)
// 팝업과 콘텐츠 스크립트 사이의 작은 상태 표시만 담당합니다.

const BADGE_COLOR = '#3B5CFF';

function updateBadge(hasPending) {
  try {
    chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    chrome.action.setBadgeText({ text: hasPending ? '1' : '' });
  } catch {
    // ignore
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['eazy_pending_fill'], (data) => {
    updateBadge(Boolean(data.eazy_pending_fill));
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'EAZY_SET_PENDING') {
    updateBadge(Boolean(msg.pending));
    sendResponse?.({ ok: true });
  } else if (msg.type === 'EAZY_CLEAR_PENDING') {
    updateBadge(false);
    sendResponse?.({ ok: true });
  }
});
