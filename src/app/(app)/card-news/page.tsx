'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  COLOR_PRESETS,
  LAYOUT_OPTIONS,
  MOOD_OPTIONS,
  resolvePalette,
} from '@/lib/card-news/presets';
import type {
  CardNewsDeck,
  CardNewsDesign,
  ColorPresetId,
  FontMood,
  LayoutSkeleton,
} from '@/lib/card-news/types';

interface PreviewImage {
  index: number;
  dataUrl: string;
  width: number;
  height: number;
}

const STORAGE_KEY = 'eazy_card_news_settings_v1';
const PRESET_ORDER: ColorPresetId[] = ['terracotta', 'cherry', 'modern_black', 'cream_beige'];

async function fileToResizedDataUrl(file: File, maxSide = 1400): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
    image.src = dataUrl;
  });
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function CardNewsPage() {
  // 입력
  const [shopName, setShopName] = useState('');
  const [instagramId, setInstagramId] = useState('');
  const [topic, setTopic] = useState('');
  const [painPoint, setPainPoint] = useState('');
  const [highlight, setHighlight] = useState('');
  const [offerDetail, setOfferDetail] = useState('');
  const [cta, setCta] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [slideCount, setSlideCount] = useState(6);

  // 디자인
  const [layout, setLayout] = useState<LayoutSkeleton>('editorial');
  const [preset, setPreset] = useState<ColorPresetId | 'custom'>('terracotta');
  const [customBg, setCustomBg] = useState('#F6EEE5');
  const [customAccent, setCustomAccent] = useState('#C0693C');
  const [mood, setMood] = useState<FontMood>('serif');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoOn, setPhotoOn] = useState<'cover' | 'all' | 'none'>('cover');

  // 결과
  const [deck, setDeck] = useState<CardNewsDeck | null>(null);
  const [images, setImages] = useState<PreviewImage[]>([]);
  const [demoNotice, setDemoNotice] = useState('');
  const [generating, setGenerating] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState('');

  const renderSeq = useRef(0);
  const hydrated = useRef(false);

  // 설정 복원
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (typeof s.shopName === 'string') setShopName(s.shopName);
        if (typeof s.instagramId === 'string') setInstagramId(s.instagramId);
        if (['editorial', 'clean', 'impact'].includes(s.layout)) setLayout(s.layout);
        if (['terracotta', 'cherry', 'modern_black', 'cream_beige', 'custom'].includes(s.preset)) setPreset(s.preset);
        if (typeof s.customBg === 'string') setCustomBg(s.customBg);
        if (typeof s.customAccent === 'string') setCustomAccent(s.customAccent);
        if (['serif', 'modern', 'bold'].includes(s.mood)) setMood(s.mood);
        if (['cover', 'all', 'none'].includes(s.photoOn)) setPhotoOn(s.photoOn);
        if (Number.isInteger(s.slideCount)) setSlideCount(Math.min(8, Math.max(5, s.slideCount)));
      }
    } catch {
      // 저장된 설정이 깨졌으면 무시
    }
    hydrated.current = true;
  }, []);

  // 설정 저장
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ shopName, instagramId, layout, preset, customBg, customAccent, mood, photoOn, slideCount }),
      );
    } catch {
      // 저장 실패는 무시
    }
  }, [shopName, instagramId, layout, preset, customBg, customAccent, mood, photoOn, slideCount]);

  const design: CardNewsDesign = useMemo(
    () => ({
      layout,
      preset,
      mood,
      customBg,
      customAccent,
      shopName,
      instagramId,
      photoDataUrl,
      photoOn,
    }),
    [layout, preset, mood, customBg, customAccent, shopName, instagramId, photoDataUrl, photoOn],
  );

  const palette = useMemo(() => resolvePalette(design), [design]);

  const requestPreview = useCallback(
    async (targetDeck: CardNewsDeck, targetDesign: CardNewsDesign) => {
      const seq = ++renderSeq.current;
      setRendering(true);
      setError('');
      try {
        const res = await fetch('/api/card-news/render', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deck: targetDeck, design: targetDesign }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || '미리보기 렌더링에 실패했습니다.');
        if (seq !== renderSeq.current) return;
        setImages(data.images || []);
      } catch (e) {
        if (seq !== renderSeq.current) return;
        setError(e instanceof Error ? e.message : '미리보기 렌더링에 실패했습니다.');
      } finally {
        if (seq === renderSeq.current) setRendering(false);
      }
    },
    [],
  );

  // 덱 또는 디자인이 바뀌면 자동으로 미리보기 재렌더 (디바운스)
  useEffect(() => {
    if (!deck) return;
    const timer = setTimeout(() => {
      requestPreview(deck, design);
    }, 450);
    return () => clearTimeout(timer);
  }, [deck, design, requestPreview]);

  async function handleGenerate() {
    if (!shopName.trim() && !topic.trim()) {
      setError('샵 이름이나 홍보할 주제를 먼저 입력해주세요.');
      return;
    }
    setGenerating(true);
    setError('');
    setDemoNotice('');
    try {
      const res = await fetch('/api/card-news/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName,
          instagramId,
          topic,
          painPoint,
          highlight,
          offerDetail,
          cta,
          slideCount,
          layout,
          mood,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || '카드뉴스 문구 생성에 실패했습니다.');
      setDeck(data.deck);
      if (data.demo) {
        setDemoNotice(
          data.warning ||
            (data.reason === 'no_api_key'
              ? 'AI 키가 없는 개발 환경이라 샘플 문구로 만들었습니다. 문구는 자유롭게 바꿔서 다시 렌더할 수 있어요.'
              : '샘플 문구로 만들었습니다.'),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '카드뉴스 문구 생성에 실패했습니다.');
    } finally {
      setGenerating(false);
    }
  }

  async function fetchSlideBlob(index: number): Promise<Blob> {
    if (!deck) throw new Error('먼저 카드뉴스를 만드세요.');
    const res = await fetch('/api/card-news/render/slide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deck, design, index }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data?.error || '이미지 다운로드에 실패했습니다.');
    }
    return res.blob();
  }

  async function handleDownloadOne(index: number) {
    setDownloading(`one-${index}`);
    setError('');
    try {
      const blob = await fetchSlideBlob(index);
      triggerDownload(blob, `card-news-${String(index + 1).padStart(2, '0')}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '이미지 다운로드에 실패했습니다.');
    } finally {
      setDownloading(null);
    }
  }

  async function handleDownloadZip() {
    if (!deck) return;
    setDownloading('zip');
    setError('');
    try {
      const zip = new JSZip();
      const folder = zip.folder('eazy-card-news') || zip;
      for (let i = 0; i < deck.slides.length; i++) {
        setDownloading(`zip-${i}`);
        const blob = await fetchSlideBlob(i);
        folder.file(`card-news-${String(i + 1).padStart(2, '0')}.png`, blob);
      }
      const out = await zip.generateAsync({ type: 'blob' });
      const base = (topic || shopName || 'eazy').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 30) || 'eazy';
      triggerDownload(out, `${base}-카드뉴스.zip`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ZIP 다운로드에 실패했습니다.');
    } finally {
      setDownloading(null);
    }
  }

  async function handlePhotoChange(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('이미지 파일만 올릴 수 있어요.');
      return;
    }
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      setPhotoDataUrl(dataUrl);
      if (photoOn === 'none') setPhotoOn('cover');
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '사진을 불러오지 못했습니다.');
    }
  }

  // 슬라이드 문구 간단 수정
  function updateSlide(index: number, patch: Partial<CardNewsDeck['slides'][number]>) {
    setDeck((prev) => {
      if (!prev) return prev;
      const slides = prev.slides.map((s, i) => (i === index ? { ...s, ...patch } : s));
      return { ...prev, slides };
    });
  }

  const zipBusy = downloading?.startsWith('zip') ?? false;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-black tracking-tight">인스타 카드뉴스 생성기</h1>
          <p className="mt-1 text-sm text-gray-500">
            샵 이름과 홍보할 주제를 넣고 디자인을 고르면, 1080×1350 카드뉴스 이미지를 만들어 드려요.
          </p>
        </div>
        <span className="rounded-full bg-[#E8ECFF] px-3 py-1 text-xs font-bold text-[#3B5CFF]">1차 프로토타입</span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 왼쪽: 입력 + 디자인 */}
        <div className="space-y-5 lg:col-span-5">
          {/* 1. 기본 정보 */}
          <section className="rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-xs font-bold text-white">1</span>
              <h2 className="text-sm font-bold">샵 정보</h2>
            </div>
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-gray-500">샵 이름</span>
                <input
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="예: 플러피뷰티"
                  maxLength={30}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-gray-500">인스타그램 아이디</span>
                <input
                  value={instagramId}
                  onChange={(e) => setInstagramId(e.target.value)}
                  placeholder="@fluffy.beauty"
                  maxLength={40}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-gray-500">홍보할 상품 · 시술 · 주제</span>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="예: 자연눈썹 콤보"
                  maxLength={80}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                className="text-xs font-semibold text-[#3B5CFF] hover:underline"
              >
                {showMore ? '추가 정보 접기 ▲' : '고민 · 차별점 · 예약 방법 넣기 ▼'}
              </button>

              {showMore ? (
                <div className="space-y-3 pt-1">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-gray-500">고객의 고민 / 망설임</span>
                    <textarea
                      value={painPoint}
                      onChange={(e) => setPainPoint(e.target.value)}
                      placeholder="예: 하고 나서 어색할까 봐, 처음이라 뭐가 맞는지 모르겠어요"
                      rows={2}
                      maxLength={200}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-gray-500">강조할 포인트 / 차별점</span>
                    <input
                      value={highlight}
                      onChange={(e) => setHighlight(e.target.value)}
                      placeholder="예: 상담부터 사후 케어까지 1:1"
                      maxLength={200}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-gray-500">가격 · 상품 정보</span>
                    <input
                      value={offerDetail}
                      onChange={(e) => setOfferDetail(e.target.value)}
                      placeholder="예: 자연눈썹 콤보 18만원"
                      maxLength={120}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-gray-500">예약 방법 (CTA)</span>
                    <input
                      value={cta}
                      onChange={(e) => setCta(e.target.value)}
                      placeholder="예: 네이버 예약"
                      maxLength={40}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#3B5CFF] focus:outline-none"
                    />
                  </label>
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-gray-500">커버 사진 (선택)</span>
                    <div className="flex items-center gap-3">
                      {photoDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photoDataUrl} alt="커버 사진" className="h-16 w-16 rounded-xl border border-gray-200 object-cover" />
                      ) : null}
                      <label className="cursor-pointer rounded-xl border border-dashed border-gray-300 px-3 py-2 text-xs font-semibold text-gray-600 hover:border-[#3B5CFF] hover:text-[#3B5CFF]">
                        사진 올리기
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handlePhotoChange(e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {photoDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setPhotoDataUrl(null)}
                          className="text-xs text-gray-500 hover:text-red-500"
                        >
                          삭제
                        </button>
                      ) : null}
                    </div>
                    {photoDataUrl ? (
                      <div className="mt-2 flex gap-1.5">
                        {(
                          [
                            ['cover', '커버만'],
                            ['all', '모든 장'],
                            ['none', '사용 안 함'],
                          ] as const
                        ).map(([k, label]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setPhotoOn(k)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              photoOn === k ? 'bg-black text-white' : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div>
                <span className="mb-1 block text-xs font-semibold text-gray-500">슬라이드 장수</span>
                <div className="flex gap-1.5">
                  {[5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSlideCount(n)}
                      className={`flex-1 rounded-xl border px-2 py-2 text-xs font-bold ${
                        slideCount === n
                          ? 'border-black bg-black text-white'
                          : 'border-gray-200 text-gray-600 hover:border-gray-400'
                      }`}
                    >
                      {n}장
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. 레이아웃 */}
          <section className="rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-xs font-bold text-white">2</span>
              <h2 className="text-sm font-bold">레이아웃</h2>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                    layout === opt.id ? 'border-[#3B5CFF] bg-[#F4F6FF]' : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <LayoutThumb kind={opt.id} palette={palette} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{opt.name}</div>
                    <div className="text-xs text-gray-500">{opt.description}</div>
                  </div>
                  {layout === opt.id ? <span className="ml-auto text-xs font-bold text-[#3B5CFF]">✓</span> : null}
                </button>
              ))}
            </div>
          </section>

          {/* 3. 컬러 */}
          <section className="rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-xs font-bold text-white">3</span>
              <h2 className="text-sm font-bold">컬러</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_ORDER.map((id) => {
                const p = COLOR_PRESETS[id];
                const active = preset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreset(id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active ? 'border-[#3B5CFF] bg-[#F4F6FF]' : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    <div
                      className="mb-2 flex h-10 w-full items-center justify-center rounded-lg text-[10px] font-bold"
                      style={{ background: p.bg, border: `1px solid ${p.line}` }}
                    >
                      <span
                        className="rounded-full px-2 py-1"
                        style={{ background: p.accent, color: p.onAccent }}
                      >
                        Aa
                      </span>
                    </div>
                    <div className="text-xs font-bold">{p.name}</div>
                    <div className="text-[10px] text-gray-500">{p.description}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setPreset('custom')}
              className={`mt-2 flex w-full items-center justify-between rounded-xl border p-3 text-left ${
                preset === 'custom' ? 'border-[#3B5CFF] bg-[#F4F6FF]' : 'border-gray-200 hover:border-gray-400'
              }`}
            >
              <div>
                <div className="text-xs font-bold">내 색 직접 고르기</div>
                <div className="text-[10px] text-gray-500">배경색과 포인트색을 자유롭게</div>
              </div>
              <div className="flex gap-1">
                <span className="h-6 w-6 rounded-full border border-gray-200" style={{ background: customBg }} />
                <span className="h-6 w-6 rounded-full border border-gray-200" style={{ background: customAccent }} />
              </div>
            </button>
            {preset === 'custom' ? (
              <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-600">
                  <input
                    type="color"
                    value={customBg}
                    onChange={(e) => setCustomBg(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-gray-200 bg-white"
                  />
                  배경색
                  <span className="text-[10px] font-normal text-gray-400">{customBg}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-600">
                  <input
                    type="color"
                    value={customAccent}
                    onChange={(e) => setCustomAccent(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-gray-200 bg-white"
                  />
                  포인트색
                  <span className="text-[10px] font-normal text-gray-400">{customAccent}</span>
                </label>
              </div>
            ) : null}
          </section>

          {/* 4. 무드/폰트 */}
          <section className="rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black text-xs font-bold text-white">4</span>
              <h2 className="text-sm font-bold">무드 · 글꼴</h2>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MOOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMood(opt.id)}
                  className={`rounded-xl border px-2 py-3 text-center transition-colors ${
                    mood === opt.id ? 'border-[#3B5CFF] bg-[#F4F6FF]' : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <div
                    className={`text-lg leading-none ${
                      opt.id === 'serif' ? 'font-serif' : opt.id === 'bold' ? 'font-black' : 'font-semibold'
                    }`}
                  >
                    가나다
                  </div>
                  <div className="mt-1.5 text-xs font-bold">{opt.name}</div>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-gray-400">
              {MOOD_OPTIONS.find((m) => m.id === mood)?.description}
            </p>
          </section>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="w-full rounded-2xl bg-[#3B5CFF] px-4 py-4 text-base font-black text-white transition-colors hover:bg-[#2A45E0] disabled:opacity-60"
          >
            {generating ? '카드뉴스 문구 만드는 중…' : images.length ? '문구 다시 만들기 ✨' : '카드뉴스 만들기 ✨'}
          </button>

          {error ? (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">{error}</div>
          ) : null}
          {demoNotice ? (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-700">{demoNotice}</div>
          ) : null}
        </div>

        {/* 오른쪽: 미리보기 */}
        <div className="lg:col-span-7">
          <section className="rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-bold">실시간 미리보기</h2>
                <p className="text-xs text-gray-500">
                  1080×1350 (4:5) · {deck ? `${deck.slides.length}장` : '아직 생성 전'}
                  {rendering ? ' · 렌더링 중…' : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={!deck || !images.length || zipBusy || rendering}
                  className="rounded-xl border border-black px-4 py-2 text-xs font-bold text-black hover:bg-black hover:text-white disabled:opacity-40"
                >
                  {zipBusy ? `ZIP 만드는 중… (${downloading?.split('-')[1] ? Number(downloading.split('-')[1]) + 1 : 1}/${deck?.slides.length ?? 0})` : '전체 ZIP 다운로드'}
                </button>
              </div>
            </div>

            {!deck ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
                <div className="text-4xl">🖼️</div>
                <p className="mt-3 text-sm font-bold text-gray-700">왼쪽에서 정보를 넣고 “카드뉴스 만들기”를 눌러보세요</p>
                <p className="mt-1 text-xs text-gray-500">
                  표지 → 고민 → 사실 → 샵의 방식 → 후기 → 예약 순서로 문구를 만들고, 디자인을 바꾸면 바로 다시 그려져요.
                </p>
              </div>
            ) : (
              <>
                {deck.seriesTitle ? (
                  <div className="mb-3 rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
                    <span className="font-bold text-gray-800">시리즈 제목</span> · {deck.seriesTitle}
                  </div>
                ) : null}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {deck.slides.map((slide, i) => {
                    const img = images[i];
                    return (
                      <div key={i} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                        <div className="relative aspect-[4/5] w-full bg-gray-100">
                          {img ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={img.dataUrl} alt={`슬라이드 ${i + 1}`} className="h-full w-full object-contain" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-xs text-gray-400">
                              {rendering ? '그리는 중…' : '아직 렌더 전'}
                            </div>
                          )}
                          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                            {i + 1} / {deck.slides.length}
                          </span>
                        </div>
                        <div className="space-y-2 p-3">
                          <div className="flex items-center justify-between">
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold uppercase text-gray-500">
                              {slide.role}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDownloadOne(i)}
                              disabled={downloading === `one-${i}` || rendering}
                              className="rounded-lg bg-black px-2.5 py-1 text-[11px] font-bold text-white hover:bg-gray-800 disabled:opacity-40"
                            >
                              {downloading === `one-${i}` ? '저장 중…' : 'PNG 저장'}
                            </button>
                          </div>
                          <input
                            value={slide.headline.replace(/\n/g, ' / ')}
                            onChange={(e) => updateSlide(i, { headline: e.target.value.replace(/ \/ /g, '\n') })}
                            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs font-bold focus:border-[#3B5CFF] focus:outline-none"
                            aria-label={`슬라이드 ${i + 1} 헤드라인`}
                          />
                          <textarea
                            value={slide.body || ''}
                            onChange={(e) => updateSlide(i, { body: e.target.value })}
                            rows={2}
                            placeholder="본문"
                            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs focus:border-[#3B5CFF] focus:outline-none"
                            aria-label={`슬라이드 ${i + 1} 본문`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-[11px] text-gray-400">
                  문구를 고치면 미리보기가 자동으로 다시 그려져요. 저장한 PNG(1080×1350)는 인스타그램에 그대로 올리면 됩니다.
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function LayoutThumb({ kind, palette }: { kind: LayoutSkeleton; palette: { bg: string; card: string; accent: string; line: string } }) {
  return (
    <div
      className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md border"
      style={{ background: palette.bg, borderColor: palette.line }}
    >
      {kind === 'editorial' ? (
        <>
          <div className="absolute left-1.5 top-1.5 h-1 w-3 rounded-full" style={{ background: palette.accent }} />
          <div className="absolute left-1.5 top-3.5 h-1.5 w-7 rounded-sm" style={{ background: palette.accent, opacity: 0.85 }} />
          <div className="absolute bottom-1.5 left-1.5 right-1.5 h-6 rounded-md border" style={{ background: palette.card, borderColor: palette.line }} />
        </>
      ) : null}
      {kind === 'clean' ? (
        <>
          <div className="absolute left-1.5 top-1.5 h-1.5 w-1.5" style={{ background: palette.accent }} />
          <div className="absolute left-1.5 top-4 h-1 w-8 rounded-sm" style={{ background: palette.accent, opacity: 0.85 }} />
          <div className="absolute left-1.5 right-1.5 top-6 h-px" style={{ background: palette.accent }} />
          <div className="absolute left-1.5 right-1.5 top-8 h-px" style={{ background: palette.line }} />
          <div className="absolute left-1.5 right-1.5 top-10 h-px" style={{ background: palette.line }} />
          <div className="absolute left-1.5 right-1.5 top-[48px] h-px" style={{ background: palette.line }} />
        </>
      ) : null}
      {kind === 'impact' ? (
        <>
          <div className="absolute inset-0" style={{ background: palette.accent }} />
          <div className="absolute left-1.5 top-2 h-2 w-8 rounded-sm" style={{ background: palette.bg, opacity: 0.95 }} />
          <div className="absolute left-1.5 top-5 h-1.5 w-6 rounded-sm" style={{ background: palette.bg, opacity: 0.7 }} />
          <div className="absolute bottom-1.5 right-1.5 h-3 w-3 rounded-full" style={{ background: palette.bg, opacity: 0.9 }} />
        </>
      ) : null}
    </div>
  );
}
