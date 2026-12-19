// 블로그라이터 — 네이버 블로그 스마트에디터 ONE 자동 채우기 (content script)
// blog.naver.com 의 모든 프레임에 주입됩니다. 에디터가 있는 프레임에서만 동작합니다.
/* global chrome */

(() => {
  if (window.__eazyNaverPosterLoaded) return;
  window.__eazyNaverPosterLoaded = true;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // ---------- 에디터 DOM 어댑터 (스마트에디터 ONE) ----------
  // 네이버 에디터 DOM 이 바뀌면 이 선택자 목록만 고치면 됩니다.

  const TITLE_SELECTORS = [
    '.se-title-text[contenteditable="true"]',
    '.se-title-text .se-text-paragraph',
    '.se-title-text',
    '.se-document-title [contenteditable="true"]',
    '.se-document-title .se-text-paragraph',
    '[contenteditable="true"][data-placeholder*="제목"]',
    '[contenteditable="true"][aria-label*="제목"]',
    'textarea.se-title-text',
    'input.se-title-text',
  ];

  const BODY_SELECTORS = [
    '.se-main-container .se-text-paragraph',
    '.se-component-content .se-text-paragraph',
    '.se-text-paragraph',
    '.se-main-container [contenteditable="true"]',
    '[contenteditable="true"][data-placeholder*="본문"]',
  ];

  const TAG_SELECTORS = [
    'input[placeholder*="태그"]',
    '.se-tag-input input',
    'input.se_tag_input',
    '#tag_input',
  ];

  const PLACEHOLDER_TEXTS = ['내용을 입력하세요', '본문을 입력하세요', '내용을 입력해주세요'];

  function firstMatch(selectors) {
    for (const sel of selectors) {
      let el = null;
      try {
        el = document.querySelector(sel);
      } catch {
        el = null;
      }
      if (el) return el;
    }
    return null;
  }

  function findTitleEl() {
    return firstMatch(TITLE_SELECTORS);
  }

  function findBodyParagraphs() {
    for (const sel of BODY_SELECTORS) {
      let list = [];
      try {
        list = Array.from(document.querySelectorAll(sel));
      } catch {
        list = [];
      }
      // 에디터 본문에 해당하는 것만 (숨겨진 미리보기 등 제외)
      const visible = list.filter((el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const hasSize = rect.width > 0 && rect.height > 0;
        const editable = el.isContentEditable || el.matches('[contenteditable="true"]') || el.closest('.se-main-container');
        return hasSize || editable;
      });
      if (visible.length) return visible;
    }
    return [];
  }

  function findBodyContainer() {
    return (
      document.querySelector('.se-main-container') ||
      document.querySelector('.se-component-content') ||
      document.querySelector('.se-text-paragraph')?.closest('[contenteditable="true"]') ||
      null
    );
  }

  function findTagInput() {
    for (const sel of TAG_SELECTORS) {
      try {
        const el = document.querySelector(sel);
        if (el && el.tagName === 'INPUT') return el;
      } catch {
        // ignore
      }
    }
    return null;
  }

  function editorSnapshot() {
    return { title: findTitleEl(), paragraphs: findBodyParagraphs() };
  }

  async function waitForEditor(timeoutMs) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const snap = editorSnapshot();
      if (snap.title && snap.paragraphs.length) return snap;
      await sleep(350);
    }
    return null;
  }

  // ---------- 입력 도우미 ----------

  function cleanText(value) {
    return String(value == null ? '' : value).replace(/\r\n/g, '\n').replace(/\u200b/g, '');
  }

  function prepareBody(body, options) {
    const guideToSlot = !options || options.guideToPhotoSlot !== false;
    let text = cleanText(body);
    if (guideToSlot) {
      text = text.replace(/\[\s*편집가이드\s*[:：]\s*([^\]]*)\]/g, (_m, inner) => {
        const content = String(inner || '').replace(/\s+/g, ' ').trim();
        return content ? `[사진 자리] ${content}` : '[사진 자리]';
      });
    }
    text = text.replace(/\n{3,}/g, '\n\n');
    return text.trim();
  }

  function isPlaceholderParagraph(el) {
    const t = (el.textContent || '').replace(/\u200b/g, '').trim();
    return PLACEHOLDER_TEXTS.includes(t);
  }

  function placeCaretAtEnd(el) {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function selectAllContents(el) {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function setNativeValue(el, value) {
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, value);
    } else {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function dispatchPaste(target, text) {
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const ev = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      target.dispatchEvent(ev);
      return true;
    } catch {
      return false;
    }
  }

  function setTitle(title) {
    const el = findTitleEl();
    if (!el) return false;
    const target =
      el.matches('[contenteditable="true"], textarea, input')
        ? el
        : el.querySelector('[contenteditable="true"], .se-text-paragraph, textarea, input') || el;
    const value = cleanText(title).replace(/\n+/g, ' ').trim();
    if (!value) return true;

    try {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
    } catch {
      // ignore
    }

    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
      target.click();
      target.focus();
      setNativeValue(target, value);
      return true;
    }

    if (!target.isContentEditable && !target.matches('[contenteditable]')) {
      // contenteditable이 아니면 편집할 수 없음
      return false;
    }

    target.click();
    target.focus();
    selectAllContents(target);
    dispatchPaste(target, value);
    let current = cleanText(target.textContent).trim();
    if (!current.includes(value.slice(0, Math.min(5, value.length)))) {
      let ok = false;
      try {
        ok = document.execCommand('insertText', false, value);
      } catch {
        ok = false;
      }
      current = cleanText(target.textContent).trim();
      if (!ok || !current.includes(value.slice(0, Math.min(5, value.length)))) {
        target.textContent = value;
        try {
          target.dispatchEvent(
            new InputEvent('input', { bubbles: true, cancelable: false, inputType: 'insertText', data: value }),
          );
        } catch {
          target.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }
    target.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function insertTextAtCaret(text) {
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch {
      ok = false;
    }
    if (ok) return true;
    // 폴백: 선택 영역에 텍스트 노드 직접 삽입 + input 이벤트
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    const host = node.parentElement && (node.parentElement.closest('[contenteditable="true"]') || node.parentElement);
    if (host) {
      try {
        host.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      } catch {
        host.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    return true;
  }

  function insertParagraphBreak() {
    let ok = false;
    try {
      ok = document.execCommand('insertParagraph', false, undefined);
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        ok = document.execCommand('insertLineBreak', false, undefined);
      } catch {
        ok = false;
      }
    }
    return ok;
  }

  async function fillBody(lines) {
    const paragraphs = findBodyParagraphs();
    if (!paragraphs.length) return { ok: false, paragraphs: 0 };
    let last = paragraphs[paragraphs.length - 1];
    try {
      last.scrollIntoView({ block: 'center', behavior: 'auto' });
    } catch {
      // ignore
    }

    const editable = last.isContentEditable ? last : last.querySelector('[contenteditable="true"]') || last;
    if (!editable.isContentEditable && !editable.matches('[contenteditable]')) {
      return { ok: false, paragraphs: 0 };
    }

    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // ignore
    }

    editable.click();
    editable.focus();
    await sleep(60);
    if (isPlaceholderParagraph(editable)) {
      selectAllContents(editable);
      try {
        document.execCommand('delete', false);
      } catch {
        editable.textContent = '';
      }
    } else {
      selectAllContents(editable);
      try {
        document.execCommand('delete', false);
      } catch {
        editable.textContent = '';
      }
    }
    placeCaretAtEnd(editable);
    await sleep(40);

    // 1차 시도: SmartEditor ONE이 가장 잘 인식하는 ClipboardEvent('paste')
    const fullText = lines.join('\n');
    const pasteTarget = editable.closest('[contenteditable="true"]') || editable;
    dispatchPaste(pasteTarget, fullText);
    await sleep(160);

    const containerAfterPaste = findBodyContainer() || document.body;
    const flatAfterPaste = cleanText(containerAfterPaste.innerText || containerAfterPaste.textContent || '').replace(/\s+/g, '');
    const probe = cleanText(fullText).replace(/\s+/g, '').slice(0, 6);
    if (probe && flatAfterPaste.includes(probe)) {
      return { ok: true, paragraphs: lines.length };
    }

    // 2차 폴백: 줄 단위 insertText + insertParagraph
    let typedParagraphs = 1;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length > 0) {
        insertTextAtCaret(line);
        await sleep(24);
      }
      if (i < lines.length - 1) {
        insertParagraphBreak();
        typedParagraphs += 1;
        await sleep(36);
      }
    }
    return { ok: true, paragraphs: typedParagraphs };
  }

  async function fillTags(tags) {
    const list = (tags || []).map((t) => String(t).trim().replace(/^#+/, '')).filter(Boolean);
    if (!list.length) return false;
    const input = findTagInput();
    if (!input) return false;
    try {
      input.focus();
      for (const tag of list) {
        input.value = tag;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const down = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
        input.dispatchEvent(down);
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        await sleep(70);
      }
      return true;
    } catch {
      return false;
    }
  }

  // ---------- 토스트 ----------

  function showToast(message, kind) {
    try {
      let el = document.getElementById('eazy-blogwriter-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'eazy-blogwriter-toast';
        (document.body || document.documentElement).appendChild(el);
      }
      el.textContent = message;
      const bg = kind === 'error' ? '#b91c1c' : '#111111';
      el.style.cssText = [
        'position:fixed',
        'left:50%',
        'bottom:28px',
        'transform:translateX(-50%)',
        'z-index:2147483647',
        'max-width:min(520px,88vw)',
        'padding:14px 20px',
        'border-radius:14px',
        `background:${bg}`,
        'color:#fff',
        'font-family:Pretendard,-apple-system,Apple SD Gothic Neo,Malgun Gothic,sans-serif',
        'font-size:15px',
        'font-weight:700',
        'line-height:1.45',
        'box-shadow:0 10px 30px rgba(0,0,0,0.25)',
        'text-align:center',
        'pointer-events:none',
        'word-break:keep-all',
      ].join(';');
      clearTimeout(el.__eazyTimer);
      el.__eazyTimer = setTimeout(() => {
        el.remove();
      }, 6000);
    } catch {
      // ignore
    }
  }

  // ---------- 메인 채우기 ----------

  async function fillPost(post, options) {
    if (!post || typeof post !== 'object') return { ok: false, error: 'BAD_POST' };
    const title = cleanText(post.title || '').trim();
    const body = prepareBody(post.body || '', options);
    const tags = Array.isArray(post.tags) ? post.tags : [];
    if (!title && !body) return { ok: false, error: 'EMPTY_POST' };

    const snap = await waitForEditor(20000);
    if (!snap) return { ok: false, error: 'NO_EDITOR' };

    const titleOk = title ? setTitle(title) : true;
    await sleep(120);

    const lines = body ? body.split('\n') : [];
    let bodyResult = { ok: true, paragraphs: 0 };
    if (lines.length) {
      bodyResult = await fillBody(lines);
    }
    await sleep(200);

    // 검증: 에디터에 실제로 들어갔는지 확인
    const container = findBodyContainer() || document.body;
    const flat = cleanText(container.innerText || container.textContent || '').replace(/\s+/g, '');
    const probeSource = cleanText(body).replace(/\s+/g, '').slice(0, 10);
    const titleProbe = title.replace(/\s+/g, '').slice(0, 5);
    const bodyFilled = !probeSource || flat.includes(probeSource.slice(0, Math.min(6, probeSource.length)));
    const titleFilled = !titleProbe || cleanText(document.body.innerText || '').replace(/\s+/g, '').includes(titleProbe);

    if (!bodyFilled && (!titleFilled || lines.length)) {
      return { ok: false, error: 'NAVER_EDITOR_CHANGED', partial: { titleFilled, bodyFilled } };
    }

    const tagsFilled = tags.length ? await fillTags(tags) : false;

    showToast(
      '블로그라이터: 제목과 본문을 채웠어요. 확인하고 사진을 넣은 뒤 직접 발행해 주세요.',
      'success',
    );

    return {
      ok: Boolean(titleOk || bodyResult.ok),
      paragraphs: bodyResult.paragraphs,
      titleFilled,
      bodyFilled,
      tagsFilled,
      tags,
    };
  }

  // ---------- 팝업 메시지 ----------

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return undefined;

    if (msg.type === 'EAZY_PING') {
      if (findTitleEl() || findBodyParagraphs().length) sendResponse({ ok: true });
      return undefined;
    }

    if (msg.type === 'EAZY_FILL') {
      fillPost(msg.post, msg.options)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String((err && err.message) || err) }));
      return true; // 비동기 응답
    }

    return undefined;
  });

  // ---------- 새 탭에서 자동 채우기 (예약된 글) ----------

  async function checkPendingOnLoad() {
    try {
      if (!chrome.runtime || !chrome.storage || !chrome.storage.local) return;
      const data = await chrome.storage.local.get(['eazy_pending_fill']);
      const pending = data && data.eazy_pending_fill;
      if (!pending) return;
      if (Date.now() - (pending.at || 0) > 120000) {
        await chrome.storage.local.remove(['eazy_pending_fill']);
        return;
      }

      // 에디터가 있는 프레임에서만 진행 (최대 15초 대기)
      const ready = await waitForEditor(15000);
      if (!ready) return;

      // 다른 프레임이 먼저 가져갔는지 다시 확인 후 선점
      const again = await chrome.storage.local.get(['eazy_pending_fill']);
      if (!again || !again.eazy_pending_fill) return;
      await chrome.storage.local.remove(['eazy_pending_fill']);
      try {
        Promise.resolve(chrome.runtime.sendMessage({ type: 'EAZY_CLEAR_PENDING' })).catch(() => {});
      } catch {
        // ignore
      }

      const res = await fillPost(pending.post, pending.options);
      if (!res.ok) {
        showToast('블로그라이터: 자동 입력에 실패했어요. 확장 아이콘에서 본문을 복사해 주세요.', 'error');
      }
    } catch {
      // ignore
    }
  }

  // 페이지 준비 완료 후 실행 (에디터는 비동기로 뜨므로 약간 늦게 시작)
  setTimeout(checkPendingOnLoad, 600);
})();
