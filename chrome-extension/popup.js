// 블로그라이터 — 네이버 블로그 채우기 (popup)
/* global chrome */

const $ = (id) => document.getElementById(id);

const blogIdInput = $('blogId');
const titleInput = $('title');
const bodyInput = $('body');
const tagsInput = $('tags');
const jsonText = $('jsonText');
const optGuide = $('optGuide');
const recentSelect = $('recentSelect');
const statusBox = $('status');
const btnFill = $('btnFill');

const STORAGE = {
  blogId: 'eazy_blog_id',
  post: 'eazy_post',
  recent: 'eazy_recent',
  options: 'eazy_options',
};

// ---------- 텍스트 도우미 ----------

function normalizeTags(input) {
  let arr = [];
  if (Array.isArray(input)) arr = input;
  else if (typeof input === 'string') arr = input.split(/[\s,]+/);
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    if (typeof raw !== 'string') continue;
    const t = raw.trim().replace(/^#+/, '').replace(/[#,]/g, '');
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= 20) break;
  }
  return out;
}

function tagsToString(tags) {
  return (tags || []).join(', ');
}

/**
 * [편집가이드: 내용] → [사진 자리] 내용
 * 이미 [사진 자리]로 적힌 줄은 그대로 둡니다.
 */
function prepareBody(body, options) {
  const guideToSlot = !options || options.guideToPhotoSlot !== false;
  let text = String(body || '').replace(/\r\n/g, '\n');
  if (guideToSlot) {
    text = text.replace(/\[\s*편집가이드\s*[:：]\s*([^\]]*)\]/g, (_m, inner) => {
      const content = String(inner || '').replace(/\s+/g, ' ').trim();
      return content ? `[사진 자리] ${content}` : '[사진 자리]';
    });
  }
  // 과도한 빈 줄 정리(문단 사이 최대 1줄)
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

function formatForClipboard(post, options) {
  const lines = [];
  if (post.title) lines.push(post.title, '');
  lines.push(prepareBody(post.body, options));
  const tags = normalizeTags(post.tags);
  if (tags.length) {
    lines.push('', tags.map((t) => `#${t}`).join(' '));
  }
  return lines.join('\n').trim();
}

function hashtagsOnly(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  if (tokens.every((t) => /^#[^\s#]+$/.test(t))) return tokens.map((t) => t.slice(1));
  return null;
}

/** JSON 또는 일반 텍스트(첫 줄 제목, 나머지 본문)를 글 객체로 변환 */
function parsePostText(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      const title = obj.title ?? obj.headline ?? obj.subject ?? obj.heading ?? '';
      const body = obj.body ?? obj.content ?? obj.text ?? obj.plain ?? '';
      const tags = obj.tags ?? obj.hashtags ?? obj.keywords ?? [];
      return { title: String(title || ''), body: String(body || ''), tags: normalizeTags(tags) };
    } catch {
      // JSON이 아니면 아래 일반 텍스트로 처리
    }
  }

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return null;
  const title = lines[firstIdx].trim();
  const rest = lines.slice(firstIdx + 1);
  let tags = [];
  // 마지막 비어있지 않은 줄이 해시태그만으로 된 줄이면 태그로 분리
  let lastIdx = rest.length - 1;
  while (lastIdx >= 0 && !rest[lastIdx].trim()) lastIdx--;
  if (lastIdx >= 0) {
    const t = hashtagsOnly(rest[lastIdx]);
    if (t) {
      tags = normalizeTags(t);
      rest.splice(lastIdx);
    }
  }
  return { title, body: rest.join('\n').trim(), tags };
}

// ---------- 상태/저장 ----------

let saveTimer = null;

function setStatus(message, kind = 'info') {
  statusBox.hidden = !message;
  statusBox.textContent = message || '';
  statusBox.className = `status ${kind}`;
}

function collectPost() {
  return {
    title: titleInput.value.trim(),
    body: bodyInput.value,
    tags: normalizeTags(tagsInput.value),
  };
}

function applyPost(post) {
  if (!post) return;
  titleInput.value = post.title || '';
  bodyInput.value = post.body || '';
  tagsInput.value = tagsToString(normalizeTags(post.tags));
}

function renderRecent(recent) {
  const list = Array.isArray(recent) ? recent : [];
  recentSelect.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '최근 글…';
  recentSelect.appendChild(placeholder);
  list.forEach((p, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = (p.title || '(제목 없음)').slice(0, 28);
    recentSelect.appendChild(opt);
  });
  recentSelect.hidden = list.length === 0;
  recentSelect.dataset.list = JSON.stringify(list);
}

function scheduleDraftSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    chrome.storage.local.set({ [STORAGE.post]: collectPost() });
  }, 250);
}

async function saveAll(post) {
  await chrome.storage.local.set({ [STORAGE.post]: post });
  const { [STORAGE.recent]: existing } = await chrome.storage.local.get([STORAGE.recent]);
  const list = Array.isArray(existing) ? existing : [];
  const titleKey = (post.title || '').trim();
  const filtered = titleKey ? list.filter((p) => (p.title || '').trim() !== titleKey) : list;
  filtered.unshift({ ...post, savedAt: Date.now() });
  const recent = filtered.slice(0, 5);
  await chrome.storage.local.set({ [STORAGE.recent]: recent });
  renderRecent(recent);
}

// ---------- 네이버 블로그 채우기 ----------

function blogIdFromUrl(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)blog\.naver\.com$/i.test(u.hostname)) return '';
    const seg = u.pathname.split('/').filter(Boolean)[0] || '';
    if (!seg || /^(PostWriteForm|PostList|PostView|MyBlog)\.naver$/i.test(seg) || /^(api|MiniGate|search|tag|editor)$/i.test(seg)) return '';
    return decodeURIComponent(seg);
  } catch {
    return '';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 에디터 DOM이 있는 프레임 ID 목록을 찾습니다 (보통 iframe 1개). */
async function locateEditorFrames(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        const hasTitle = Boolean(
          document.querySelector(
            '.se-title-text, .se-document-title [contenteditable="true"], [contenteditable="true"][data-placeholder*="제목"]',
          ),
        );
        const hasBody = Boolean(document.querySelector('.se-main-container, .se-text-paragraph'));
        return hasTitle || hasBody;
      },
    });
    return (results || []).filter((r) => r && r.result).map((r) => r.frameId);
  } catch {
    return [];
  }
}

async function sendFillToFrame(tabId, frameId, post, options) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'EAZY_FILL', post, options }, { frameId });
    return res || { ok: false, error: 'NO_RESPONSE' };
  } catch (e) {
    const msg = String(e?.message || e);
    if (/Receiving end does not exist|Could not establish connection/i.test(msg)) {
      // 확장 설치 전에 열린 탭이면 콘텐츠 스크립트를 이 프레임에 주입 후 재시도
      try {
        await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['content-naver.js'] });
        await sleep(120);
        const res = await chrome.tabs.sendMessage(tabId, { type: 'EAZY_FILL', post, options }, { frameId });
        return res || { ok: false, error: 'NO_RESPONSE' };
      } catch (e2) {
        return { ok: false, error: 'NO_CONTENT_SCRIPT', detail: String((e2 && e2.message) || e2) };
      }
    }
    return { ok: false, error: 'SEND_FAILED', detail: msg };
  }
}

/** 네이버 블로그 탭에서 에디터 프레임을 찾아 채우기 */
async function sendFill(tabId, post, options) {
  let frames = [];
  for (let attempt = 0; attempt < 16; attempt++) {
    frames = await locateEditorFrames(tabId);
    if (frames.length) break;
    await sleep(500);
  }
  if (!frames.length) return { ok: false, error: 'NO_EDITOR' };

  let lastResult = null;
  for (const frameId of frames) {
    const res = await sendFillToFrame(tabId, frameId, post, options);
    if (res && res.ok) return res;
    if (res && res.error !== 'NO_EDITOR') lastResult = res;
  }
  return lastResult || { ok: false, error: 'NO_EDITOR' };
}

async function copyFallback(post, options, message) {
  try {
    await navigator.clipboard.writeText(formatForClipboard(post, options));
    setStatus(`${message}\n(본문은 클립보드에 복사해 두었어요 — Ctrl/Cmd+V 로 붙여넣으세요.)`, 'error');
  } catch {
    setStatus(message, 'error');
  }
}

function cleanBlogId(raw) {
  let blogId = String(raw || '').trim();
  if (/^https?:\/\//i.test(blogId)) blogId = blogIdFromUrl(blogId);
  blogId = blogId
    .replace(/^@+/, '')
    .replace(/^https?:\/\/blog\.naver\.com\//i, '')
    .split(/[/?#]/)[0]
    .trim();
  return blogId;
}

/** 글쓰기 화면을 새 탭으로 열고, 에디터가 뜨면 자동으로 채워지도록 예약합니다. */
async function openPostwriteWithPending(post, options) {
  const blogId = cleanBlogId(blogIdInput.value);
  if (!blogId) {
    blogIdInput.focus();
    setStatus('네이버 블로그 아이디를 입력해 주세요. (예: myblog — blog.naver.com/myblog 의 아이디)', 'error');
    return false;
  }
  if (blogId !== blogIdInput.value.trim()) {
    blogIdInput.value = blogId;
    chrome.storage.local.set({ [STORAGE.blogId]: blogId });
  }
  await chrome.storage.local.set({ eazy_pending_fill: { post, options, at: Date.now() } });
  Promise.resolve(chrome.runtime.sendMessage({ type: 'EAZY_SET_PENDING', pending: true })).catch(() => {});
  await chrome.tabs.create({ url: `https://blog.naver.com/${encodeURIComponent(blogId)}/postwrite` });
  setStatus(
    '새 탭에서 네이버 블로그 글쓰기를 열었어요.\n에디터가 뜨면 자동으로 제목과 본문을 채워요. (20초 안에 안 되면 글쓰기 화면에서 다시 “채우기”를 눌러 주세요.)',
    'info',
  );
  return true;
}

async function handleFill() {
  const post = collectPost();
  if (!post.title && !post.body.trim()) {
    setStatus('제목이나 본문을 먼저 입력해 주세요.', 'error');
    return;
  }
  if (!post.body.trim()) {
    setStatus('본문을 입력해 주세요.', 'error');
    return;
  }
  const options = { guideToPhotoSlot: optGuide.checked };
  await saveAll(post);

  btnFill.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url || '';
    const isNaver = /^https:\/\/([a-z0-9-]+\.)?blog\.naver\.com\//i.test(url);

    if (isNaver && tab?.id) {
      if (!blogIdInput.value.trim()) {
        const id = blogIdFromUrl(url);
        if (id) {
          blogIdInput.value = id;
          chrome.storage.local.set({ [STORAGE.blogId]: id });
        }
      }
      setStatus('에디터에 제목과 본문을 채우는 중…', 'info');
      const res = await sendFill(tab.id, post, options);
      if (res?.ok) {
        const paras = res.paragraphs ? ` (${res.paragraphs}문단)` : '';
        setStatus(
          `네이버 블로그에 채웠어요${paras}.\n제목과 본문을 확인한 뒤, 사진을 넣고 발행 버튼은 직접 눌러 주세요.` +
            (res.tagsFilled ? '\n태그도 입력했어요.' : res.tags && res.tags.length ? `\n태그는 직접 입력해 주세요: ${res.tags.map((t) => '#' + t).join(' ')}` : ''),
          'success',
        );
        return;
      }
      if (res?.error === 'NO_EDITOR') {
        // 블로그 홈 등 글쓰기 화면이 아니면 → 아이디를 알고 있을 때 글쓰기 탭을 새로 열어 자동 채우기
        const opened = await openPostwriteWithPending(post, options);
        if (!opened) {
          await copyFallback(post, options, '이 탭에서 네이버 글쓰기 에디터를 찾지 못했어요. 글쓰기 화면에서 다시 눌러 주세요.');
        }
        return;
      }
      if (res?.error === 'NO_CONTENT_SCRIPT') {
        await copyFallback(post, options, '확장이 설치되기 전에 열린 탭이에요. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
        return;
      }
      if (res?.error === 'NAVER_EDITOR_CHANGED') {
        await copyFallback(post, options, '네이버 에디터 화면이 바뀌어 자동 입력을 못 했어요. 본문을 붙여넣어 사용해 주세요.');
        return;
      }
      await copyFallback(post, options, `자동 입력에 실패했어요 (${res?.error || '알 수 없는 오류'}).`);
      return;
    }

    // 네이버 블로그 글쓰기 화면이 아닌 탭 → 글쓰기 화면을 새 탭으로 열고 자동 채우기 예약
    await openPostwriteWithPending(post, options);
  } finally {
    btnFill.disabled = false;
  }
}

// ---------- 이벤트 연결 ----------

function importIntoFields(text, sourceLabel) {
  const parsed = parsePostText(text);
  if (!parsed || (!parsed.title && !parsed.body.trim())) {
    setStatus('가져올 글 내용을 찾지 못했어요.', 'error');
    return;
  }
  applyPost(parsed);
  scheduleDraftSave();
  setStatus(`${sourceLabel}에서 제목·본문·태그를 가져왔어요.`, 'success');
}

$('btnFromClipboard').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    importIntoFields(text, '클립보드');
  } catch {
    setStatus('클립보드를 읽지 못했어요. 본문 칸에 직접 붙여넣어 주세요.', 'error');
  }
});

$('btnImportJson').addEventListener('click', () => {
  importIntoFields(jsonText.value, 'JSON');
});

$('btnExportJson').addEventListener('click', async () => {
  const post = collectPost();
  const text = JSON.stringify({ title: post.title, body: prepareBody(post.body, { guideToPhotoSlot: optGuide.checked }), tags: post.tags }, null, 2);
  jsonText.value = text;
  try {
    await navigator.clipboard.writeText(text);
    setStatus('현재 글을 JSON으로 복사했어요.', 'success');
  } catch {
    setStatus('JSON 칸에 변환했어요. 직접 복사해 주세요.', 'info');
  }
});

$('btnCopyBody').addEventListener('click', async () => {
  const post = collectPost();
  if (!post.body.trim()) {
    setStatus('복사할 본문이 없어요.', 'error');
    return;
  }
  try {
    await navigator.clipboard.writeText(formatForClipboard(post, { guideToPhotoSlot: optGuide.checked }));
    setStatus('제목·본문·태그를 클립보드에 복사했어요.', 'success');
  } catch {
    setStatus('클립보드에 복사하지 못했어요.', 'error');
  }
});

$('btnClear').addEventListener('click', () => {
  applyPost({ title: '', body: '', tags: [] });
  jsonText.value = '';
  scheduleDraftSave();
  setStatus('내용을 비웠어요.', 'info');
});

btnFill.addEventListener('click', handleFill);

recentSelect.addEventListener('change', () => {
  const idx = recentSelect.value;
  if (idx === '') return;
  try {
    const list = JSON.parse(recentSelect.dataset.list || '[]');
    const post = list[Number(idx)];
    if (post) {
      applyPost(post);
      scheduleDraftSave();
      setStatus(`최근 글 “${(post.title || '').slice(0, 24)}”을 불러왔어요.`, 'info');
    }
  } catch {
    // ignore
  }
  recentSelect.value = '';
});

[titleInput, bodyInput, tagsInput].forEach((el) => el.addEventListener('input', scheduleDraftSave));
optGuide.addEventListener('change', () => {
  chrome.storage.local.set({ [STORAGE.options]: { guideToPhotoSlot: optGuide.checked } });
});

blogIdInput.addEventListener('input', () => {
  chrome.storage.local.set({ [STORAGE.blogId]: blogIdInput.value.trim() });
});

// ---------- 시작 ----------

(async function init() {
  try {
    const data = await chrome.storage.local.get([STORAGE.blogId, STORAGE.post, STORAGE.recent, STORAGE.options]);
    if (data[STORAGE.blogId]) blogIdInput.value = data[STORAGE.blogId];
    if (data[STORAGE.post]) applyPost(data[STORAGE.post]);
    renderRecent(data[STORAGE.recent] || []);
    if (data[STORAGE.options] && typeof data[STORAGE.options] === 'object') {
      optGuide.checked = data[STORAGE.options].guideToPhotoSlot !== false;
    }

    // 현재 탭이 네이버 블로그면 블로그 아이디 자동 채움
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && !blogIdInput.value.trim()) {
      const id = blogIdFromUrl(tab.url);
      if (id) blogIdInput.value = id;
    }

    // 이어서 채워야 할 예약 글이 있는지 안내
    const pending = await chrome.storage.local.get(['eazy_pending_fill']);
    if (pending.eazy_pending_fill && Date.now() - (pending.eazy_pending_fill.at || 0) > 120000) {
      await chrome.storage.local.remove(['eazy_pending_fill']);
      Promise.resolve(chrome.runtime.sendMessage({ type: 'EAZY_CLEAR_PENDING' })).catch(() => {});
    }
  } catch (e) {
    setStatus(`초기화 오류: ${e?.message || e}`, 'error');
  }
})();
