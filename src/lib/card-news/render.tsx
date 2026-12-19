import type { CSSProperties, ReactElement, ReactNode } from 'react';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { loadCardNewsFonts } from './fonts';
import { headlineFont, normalizeHandle, resolvePalette } from './presets';
import {
  CARD_NEWS_HEIGHT,
  CARD_NEWS_WIDTH,
  type CardNewsDeck,
  type CardNewsDesign,
  type CardNewsPalette,
  type CardNewsSlide,
} from './types';

const W = CARD_NEWS_WIDTH;
const H = CARD_NEWS_HEIGHT;

// ---------- 작은 유틸 ----------

function rgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** \n 줄바꿈을 안전하게 여러 줄로 렌더 (satori 줄바꿈 이슈 회피) */
function Lines({ text, style }: { text: string; style?: CSSProperties }) {
  const lines = String(text || '').split(/\r?\n/);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', ...style }}>
      {lines.map((line, i) => (
        <div key={i} style={{ display: 'flex' }}>{line || ' '}</div>
      ))}
    </div>
  );
}

/** 헤드라인 길이에 따른 자동 폰트 크기 */
function fitHeadlineSize(headline: string, base: number): number {
  const lines = String(headline || '').split(/\r?\n/);
  const longest = Math.max(...lines.map((l) => l.trim().length), 1);
  const lineCount = lines.length;
  let size = base;
  if (longest > 8) size -= 6;
  if (longest > 11) size -= 8;
  if (longest > 14) size -= 8;
  if (longest > 18) size -= 8;
  if (lineCount >= 3) size -= 10;
  return Math.max(48, size);
}

function accentWord(slide: CardNewsSlide, deck: CardNewsDeck, index: number): string {
  if (slide.accent && slide.accent.trim()) return slide.accent.trim();
  if (deck.englishAccent && deck.englishAccent.trim()) return deck.englishAccent.trim();
  if (index === 0) return 'Beauty Note';
  return 'Note';
}

const ROLE_LABELS: Record<string, string> = {
  cover: 'Cover',
  pain: 'Issue',
  fact: 'Fact',
  method: 'How To',
  proof: 'Review',
  content: 'Story',
  cta: 'Reserve',
};

interface Ctx {
  slide: CardNewsSlide;
  index: number;
  total: number;
  deck: CardNewsDeck;
  design: CardNewsDesign;
  p: CardNewsPalette;
  photo?: string | null;
}

function showPhotoOnSlide(ctx: Ctx): boolean {
  const on = ctx.design.photoOn || 'cover';
  if (!ctx.photo || on === 'none') return false;
  if (on === 'all') return true;
  return ctx.slide.role === 'cover';
}

// ---------- 공통 조각 ----------

function PhotoBlock({ src, height, radius, border }: { src: string; height: number; radius: number; border?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt=""
      width={W}
      height={height}
      style={{
        width: '100%',
        height,
        objectFit: 'cover',
        borderRadius: radius,
        border: border || 'none',
      }}
    />
  );
}

function EditorialTopBar({ ctx }: { ctx: Ctx }) {
  const { p, slide, index, deck } = ctx;
  const accent = accentWord(slide, deck, index);
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 44 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ display: 'flex', width: 34, height: 34, borderRadius: 17, background: p.accent }} />
        <span
          style={{
            display: 'flex',
            fontFamily: 'DM Serif Display',
            fontStyle: 'italic',
            fontSize: 36,
            color: p.accent,
            letterSpacing: 0.4,
          }}
        >
          {accent}
        </span>
      </div>
      <span
        style={{
          display: 'flex',
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: 5,
          color: p.muted,
        }}
      >
        {`No. ${pad2(index + 1)}`}
      </span>
    </div>
  );
}

function Footer({ ctx, onAccent = false, pillPage = false }: { ctx: Ctx; onAccent?: boolean; pillPage?: boolean }) {
  const { p, design, index, total } = ctx;
  const handle = normalizeHandle(design.instagramId) || '@your.id';
  const shop = (design.shopName || '').trim() || 'Shop';
  const baseColor = onAccent ? rgba(p.onAccent, 0.85) : p.muted;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 26,
        borderTop: `2px solid ${onAccent ? rgba(p.onAccent, 0.3) : p.line}`,
        fontSize: 27,
        color: baseColor,
        fontFamily: 'Pretendard',
        fontWeight: 600,
      }}
    >
      <span
        style={{
          display: 'flex',
          fontFamily: 'DM Serif Display',
          fontStyle: 'italic',
          fontSize: 34,
          color: onAccent ? p.onAccent : p.accent,
        }}
      >
        {handle}
      </span>
      <span style={{ display: 'flex', letterSpacing: 2, fontSize: 26, color: baseColor }}>{shop}</span>
      {pillPage ? (
        <span
          style={{
            display: 'flex',
            fontFamily: 'DM Serif Display',
            fontSize: 28,
            color: onAccent ? p.accent : p.onAccent,
            background: onAccent ? p.onAccent : p.accent,
            padding: '8px 22px',
            borderRadius: 999,
          }}
        >
          {`${index + 1} / ${total}`}
        </span>
      ) : (
        <span
          style={{
            display: 'flex',
            fontFamily: 'DM Serif Display',
            fontSize: 34,
            color: onAccent ? p.onAccent : p.text,
          }}
        >
          {`${index + 1} / ${total}`}
        </span>
      )}
    </div>
  );
}

function KickerPill({ text, p, onAccent = false }: { text: string; p: CardNewsPalette; onAccent?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignSelf: 'flex-start',
        padding: '14px 30px',
        borderRadius: 999,
        background: onAccent ? rgba(p.onAccent, 0.18) : p.accentSoft,
        color: onAccent ? p.onAccent : p.accent,
        fontSize: 30,
        fontWeight: 700,
        letterSpacing: 1,
      }}
    >
      {text}
    </div>
  );
}

// =====================================================================
// 1) 감성 커버 + 카드형 (editorial)
// =====================================================================

function EditorialSlide(ctx: Ctx): ReactNode {
  const { slide, design, p } = ctx;
  const head = headlineFont(design.mood);
  const isCover = slide.role === 'cover';
  const isCta = slide.role === 'cta';
  const photo = showPhotoOnSlide(ctx) ? ctx.photo : null;

  if (isCover) {
    const size = fitHeadlineSize(slide.headline, 100);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
        <EditorialTopBar ctx={ctx} />
        {slide.badge ? (
          <div style={{ display: 'flex', marginBottom: 24 }}>
            <KickerPill text={slide.badge} p={p} />
          </div>
        ) : null}
        {slide.kicker ? (
          <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, color: p.accent, letterSpacing: 2, marginBottom: 22 }}>
            {slide.kicker}
          </div>
        ) : null}
        <Lines
          text={slide.headline}
          style={{
            fontFamily: head.family,
            fontWeight: head.weight,
            fontSize: size,
            lineHeight: 1.3,
            color: p.text,
            letterSpacing: design.mood === 'serif' ? -1 : -2,
            marginBottom: 30,
          }}
        />
        {slide.body ? (
          <Lines
            text={slide.body}
            style={{
              fontSize: 38,
              lineHeight: 1.6,
              color: p.subText,
              fontWeight: 400,
            }}
          />
        ) : null}
        <div style={{ display: 'flex', flex: 1, minHeight: 36 }} />
        {photo ? (
          <PhotoBlock src={photo} height={430} radius={48} border={`2px solid ${p.line}`} />
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              height: 300,
              padding: '44px 52px',
              borderRadius: 48,
              background: p.accent,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                right: -30,
                top: -70,
                width: 300,
                height: 300,
                borderRadius: 150,
                background: rgba(p.onAccent, 0.12),
              }}
            />
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                right: 110,
                bottom: -110,
                width: 240,
                height: 240,
                borderRadius: 120,
                background: rgba(p.onAccent, 0.1),
              }}
            />
            <span
              style={{
                display: 'flex',
                fontFamily: 'DM Serif Display',
                fontStyle: 'italic',
                fontSize: 72,
                lineHeight: 1.15,
                color: p.onAccent,
              }}
            >
              {accentWord(slide, ctx.deck, ctx.index)}
            </span>
            <span style={{ display: 'flex', fontSize: 30, fontWeight: 600, color: rgba(p.onAccent, 0.86), letterSpacing: 1 }}>
              {(design.shopName || '').trim() ? `${design.shopName.trim()}의 이야기` : '오늘의 이야기'}
            </span>
          </div>
        )}
        <div style={{ display: 'flex', height: 36 }} />
        <Footer ctx={ctx} />
      </div>
    );
  }

  // 내용 슬라이드 (감성 카드형)
  const size = fitHeadlineSize(slide.headline, 80);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <EditorialTopBar ctx={ctx} />
      {slide.kicker ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 22 }}>
          <div style={{ display: 'flex', width: 44, height: 4, borderRadius: 2, background: p.accent }} />
          <span style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: p.accent, letterSpacing: 2 }}>
            {slide.kicker}
          </span>
        </div>
      ) : null}
      <Lines
        text={slide.headline}
        style={{
          fontFamily: head.family,
          fontWeight: head.weight,
          fontSize: size,
          lineHeight: 1.32,
          color: p.text,
          letterSpacing: design.mood === 'serif' ? -1 : -2,
          marginBottom: 34,
        }}
      />
      {photo && !isCta ? <PhotoBlock src={photo} height={280} radius={36} border={`2px solid ${p.line}`} /> : null}
      {photo && !isCta ? <div style={{ display: 'flex', height: 26 }} /> : null}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: 360,
          padding: '50px 54px',
          borderRadius: 46,
          background: p.card,
          border: `2px solid ${p.line}`,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'flex',
            position: 'absolute',
            right: 40,
            top: 10,
            fontFamily: 'DM Serif Display',
            fontSize: 150,
            lineHeight: 1,
            color: p.accent,
            opacity: 0.14,
          }}
        >
          “
        </span>
        {slide.body ? (
          <Lines
            text={slide.body}
            style={{
              fontSize: slide.bullets && slide.bullets.length ? 34 : 41,
              lineHeight: 1.68,
              color: slide.bullets && slide.bullets.length ? p.subText : p.text,
              fontWeight: 400,
              marginBottom: slide.bullets && slide.bullets.length ? 26 : 0,
            }}
          />
        ) : null}
        {slide.bullets && slide.bullets.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: slide.body ? 4 : 0 }}>
            {slide.bullets.slice(0, 4).map((b, j) => (
              <div key={j} style={{ display: 'flex', alignItems: 'flex-start', gap: 22 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    background: p.accentSoft,
                    flexShrink: 0,
                    marginTop: 4,
                  }}
                >
                  <span style={{ display: 'flex', fontFamily: 'DM Serif Display', fontSize: 26, color: p.accent }}>
                    {pad2(j + 1)}
                  </span>
                </div>
                <span style={{ display: 'flex', fontSize: 35, lineHeight: 1.5, color: p.text, fontWeight: 500, flex: 1 }}>
                  {b}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {isCta ? (
          <div style={{ display: 'flex', flex: 1, alignItems: 'flex-end', marginTop: 30 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '26px 54px',
                borderRadius: 999,
                background: p.accent,
                color: p.onAccent,
                fontSize: 38,
                fontWeight: 800,
                letterSpacing: 1,
              }}
            >
              {slide.cta || slide.badge || '예약하기'}
            </div>
          </div>
        ) : null}
        {isCta && design.instagramId ? (
          <div style={{ display: 'flex', fontSize: 30, color: p.muted, marginTop: 20, fontWeight: 500 }}>
            {`문의 · DM ${normalizeHandle(design.instagramId)}`}
          </div>
        ) : null}
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 28 }} />
      <Footer ctx={ctx} />
    </div>
  );
}

// =====================================================================
// 2) 깔끔 정보/리스트형 (clean)
// =====================================================================

function CleanSlide(ctx: Ctx): ReactNode {
  const { slide, design, p, index, total } = ctx;
  const head = headlineFont(design.mood);
  const isCover = slide.role === 'cover';
  const isCta = slide.role === 'cta';
  const photo = showPhotoOnSlide(ctx) ? ctx.photo : null;

  const topBar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 40 }}>
      <div style={{ display: 'flex', width: 16, height: 16, background: p.accent }} />
      <span style={{ display: 'flex', fontSize: 26, fontWeight: 700, letterSpacing: 5, color: p.accent }}>
        {slide.kicker || accentWord(slide, ctx.deck, index).toUpperCase()}
      </span>
      <div style={{ display: 'flex', flex: 1, height: 2, background: p.line }} />
      <span style={{ display: 'flex', fontSize: 26, fontWeight: 600, color: p.muted, letterSpacing: 2 }}>
        {`${pad2(index + 1)} / ${pad2(total)}`}
      </span>
    </div>
  );

  if (isCover) {
    const size = fitHeadlineSize(slide.headline, 98);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
        {topBar}
        {slide.badge ? (
          <div style={{ display: 'flex', marginBottom: 26 }}>
            <div
              style={{
                display: 'flex',
                padding: '12px 28px',
                border: `3px solid ${p.accent}`,
                borderRadius: 999,
                color: p.accent,
                fontSize: 30,
                fontWeight: 700,
              }}
            >
              {slide.badge}
            </div>
          </div>
        ) : null}
        <div style={{ display: 'flex', width: 84, height: 10, background: p.accent, marginBottom: 30 }} />
        <Lines
          text={slide.headline}
          style={{
            fontFamily: head.family,
            fontWeight: head.weight,
            fontSize: size,
            lineHeight: 1.24,
            color: p.text,
            letterSpacing: design.mood === 'serif' ? -1 : -3,
            marginBottom: 28,
          }}
        />
        {slide.body ? (
          <Lines text={slide.body} style={{ fontSize: 38, lineHeight: 1.6, color: p.subText, marginBottom: 10 }} />
        ) : null}
        <div style={{ display: 'flex', flex: 1, minHeight: 36 }} />
        {photo ? (
          <PhotoBlock src={photo} height={420} radius={32} border={`2px solid ${p.line}`} />
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '40px 48px',
              borderRadius: 28,
              background: p.card,
              border: `2px solid ${p.line}`,
            }}
          >
            <span
              style={{
                display: 'flex',
                fontFamily: 'DM Serif Display',
                fontStyle: 'italic',
                fontSize: 64,
                color: p.accent,
                lineHeight: 1.1,
              }}
            >
              {accentWord(slide, ctx.deck, ctx.index)}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <span style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: p.text }}>
                {(design.shopName || '').trim() || 'Shop'}
              </span>
              <span style={{ display: 'flex', fontSize: 26, color: p.muted }}>
                {normalizeHandle(design.instagramId) || '@your.id'}
              </span>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', height: 34 }} />
        <Footer ctx={ctx} pillPage />
      </div>
    );
  }

  const size = fitHeadlineSize(slide.headline, 82);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      {topBar}
      <div style={{ display: 'flex', width: 84, height: 10, background: p.accent, marginBottom: 30 }} />
      <Lines
        text={slide.headline}
        style={{
          fontFamily: head.family,
          fontWeight: head.weight,
          fontSize: size,
          lineHeight: 1.26,
          color: p.text,
          letterSpacing: design.mood === 'serif' ? -1 : -3,
          marginBottom: 30,
        }}
      />
      {photo && !isCta ? <PhotoBlock src={photo} height={280} radius={26} border={`2px solid ${p.line}`} /> : null}
      {photo && !isCta ? <div style={{ display: 'flex', height: 26 }} /> : null}
      {slide.body ? (
        <div
          style={{
            display: 'flex',
            padding: slide.bullets && slide.bullets.length ? '30px 38px' : '46px 48px',
            borderRadius: 28,
            background: p.card,
            border: `2px solid ${p.line}`,
          }}
        >
          <Lines
            text={slide.body}
            style={{
              fontSize: slide.bullets && slide.bullets.length ? 34 : 40,
              lineHeight: 1.7,
              color: slide.bullets && slide.bullets.length ? p.subText : p.text,
              fontWeight: 400,
            }}
          />
        </div>
      ) : null}
      {slide.bullets && slide.bullets.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 30 }}>
          {slide.bullets.slice(0, 4).map((b, j) => (
            <div
              key={j}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 28,
                padding: '24px 0',
                borderTop: j === 0 ? `3px solid ${p.text}` : `1px solid ${p.line}`,
              }}
            >
              <span
                style={{
                  display: 'flex',
                  fontFamily: 'DM Serif Display',
                  fontSize: 44,
                  lineHeight: 1.15,
                  color: p.accent,
                  width: 66,
                  flexShrink: 0,
                }}
              >
                {pad2(j + 1)}
              </span>
              <span style={{ display: 'flex', fontSize: 36, lineHeight: 1.5, color: p.text, fontWeight: 500, flex: 1 }}>
                {b}
              </span>
            </div>
          ))}
          <div style={{ display: 'flex', borderTop: `1px solid ${p.line}` }} />
        </div>
      ) : null}
      <div style={{ display: 'flex', flex: 1, minHeight: 20 }} />
      {isCta ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '24px 48px',
              borderRadius: 999,
              background: p.accent,
              color: p.onAccent,
              fontSize: 36,
              fontWeight: 800,
            }}
          >
            {slide.cta || slide.badge || '예약하기'}
          </div>
          {design.instagramId ? (
            <span style={{ display: 'flex', fontSize: 30, color: p.muted, fontWeight: 600 }}>
              {`DM ${normalizeHandle(design.instagramId)}`}
            </span>
          ) : null}
        </div>
      ) : null}
      <Footer ctx={ctx} pillPage />
    </div>
  );
}

// =====================================================================
// 3) 임팩트 강조형 (impact)
// =====================================================================

function ImpactSlide(ctx: Ctx): ReactNode {
  const { slide, design, p, index, total } = ctx;
  const head = headlineFont(design.mood);
  const isCover = slide.role === 'cover';
  const isCta = slide.role === 'cta';
  const photo = showPhotoOnSlide(ctx) ? ctx.photo : null;

  if (isCover || isCta) {
    const size = fitHeadlineSize(slide.headline, isCover ? 116 : 108);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 50 }}>
          <div
            style={{
              display: 'flex',
              padding: '14px 30px',
              borderRadius: 999,
              background: rgba(p.onAccent, 0.18),
              color: p.onAccent,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: 1,
            }}
          >
            {slide.badge || slide.kicker || (design.shopName || '').trim() || 'EAZY'}
          </div>
          <span style={{ display: 'flex', fontFamily: 'DM Serif Display', fontStyle: 'italic', fontSize: 36, color: rgba(p.onAccent, 0.9) }}>
            {accentWord(slide, ctx.deck, index)}
          </span>
        </div>
        {slide.kicker && slide.badge ? (
          <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, color: rgba(p.onAccent, 0.85), marginBottom: 20, letterSpacing: 1 }}>
            {slide.kicker}
          </div>
        ) : null}
        <Lines
          text={slide.headline}
          style={{
            fontFamily: head.family,
            fontWeight: design.mood === 'bold' ? 900 : head.weight,
            fontSize: size,
            lineHeight: 1.18,
            color: p.onAccent,
            letterSpacing: design.mood === 'serif' ? -1 : -3,
            marginBottom: 34,
          }}
        />
        {slide.body ? (
          <Lines
            text={slide.body}
            style={{ fontSize: 40, lineHeight: 1.6, color: rgba(p.onAccent, 0.9), fontWeight: 500 }}
          />
        ) : null}
        <div style={{ display: 'flex', flex: 1, minHeight: 36 }} />
        {photo && isCover ? (
          <PhotoBlock src={photo} height={420} radius={40} />
        ) : null}
        {isCta ? (
          <div style={{ display: 'flex', marginBottom: 34 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '28px 58px',
                borderRadius: 999,
                background: p.onAccent,
                color: p.accent,
                fontSize: 40,
                fontWeight: 900,
                letterSpacing: 1,
              }}
            >
              {slide.cta || '예약하기'}
            </div>
          </div>
        ) : null}
        <Footer ctx={ctx} onAccent />
      </div>
    );
  }

  const size = fitHeadlineSize(slide.headline, 92);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 8 }}>
        <span
          style={{
            display: 'flex',
            fontFamily: 'DM Serif Display',
            fontSize: 168,
            lineHeight: 0.95,
            color: p.accent,
          }}
        >
          {pad2(index + 1)}
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, paddingBottom: 18 }}>
          <span style={{ display: 'flex', fontSize: 26, fontWeight: 700, letterSpacing: 4, color: p.accent }}>
            {ROLE_LABELS[slide.role] || 'NOTE'}
          </span>
          <span style={{ display: 'flex', fontSize: 26, fontWeight: 600, color: p.muted, letterSpacing: 2 }}>
            {`${pad2(index + 1)} / ${pad2(total)}`}
          </span>
        </div>
      </div>
      {slide.kicker ? (
        <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, color: p.accent, marginBottom: 18, letterSpacing: 1 }}>
          {slide.kicker}
        </div>
      ) : null}
      <Lines
        text={slide.headline}
        style={{
          fontFamily: head.family,
          fontWeight: design.mood === 'bold' ? 900 : head.weight,
          fontSize: size,
          lineHeight: 1.22,
          color: p.text,
          letterSpacing: design.mood === 'serif' ? -1 : -3,
          marginBottom: 36,
        }}
      />
      {photo ? <PhotoBlock src={photo} height={280} radius={30} /> : null}
      {photo ? <div style={{ display: 'flex', height: 28 }} /> : null}
      {slide.body || (slide.bullets && slide.bullets.length) ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            background: p.accentSoft,
            borderRadius: 34,
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', width: 16, background: p.accent }} />
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              padding: '42px 48px 42px 42px',
              gap: 22,
            }}
          >
            {slide.body ? (
              <Lines
                text={slide.body}
                style={{ fontSize: slide.bullets && slide.bullets.length ? 34 : 41, lineHeight: 1.66, color: p.text, fontWeight: 600 }}
              />
            ) : null}
            {slide.bullets && slide.bullets.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {slide.bullets.slice(0, 4).map((b, j) => (
                  <div key={j} style={{ display: 'flex', alignItems: 'flex-start', gap: 18 }}>
                    <span style={{ display: 'flex', fontFamily: 'DM Serif Display', fontSize: 36, color: p.accent, lineHeight: 1.4 }}>
                      {pad2(j + 1)}
                    </span>
                    <span style={{ display: 'flex', fontSize: 35, lineHeight: 1.5, color: p.text, fontWeight: 600, flex: 1 }}>{b}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <div style={{ display: 'flex', flex: 1, minHeight: 20 }} />
      <Footer ctx={ctx} />
    </div>
  );
}

// =====================================================================
// 렌더러
// =====================================================================

export function buildSlideElement(ctx: Ctx): ReactNode {
  const layout = ctx.design.layout || 'editorial';
  if (layout === 'clean') return <CleanSlide {...ctx} />;
  if (layout === 'impact') return <ImpactSlide {...ctx} />;
  return <EditorialSlide {...ctx} />;
}

export function buildSlideTree(
  deck: CardNewsDeck,
  design: CardNewsDesign,
  index: number,
): ReactNode {
  const slide = deck.slides[index];
  const p = resolvePalette(design);
  const photo = design.photoDataUrl || null;
  const ctx: Ctx = {
    slide,
    index,
    total: deck.slides.length,
    deck,
    design,
    p,
    photo,
  };
  // 임팩트형의 표지·CTA는 포인트 컬러로 꽉 채운 배경
  const fullAccent = design.layout === 'impact' && (slide.role === 'cover' || slide.role === 'cta');
  return (
    <div
      lang="ko"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: W,
        height: H,
        boxSizing: 'border-box',
        padding: '86px 92px 66px',
        background: fullAccent ? p.accent : p.bg,
        color: fullAccent ? p.onAccent : p.text,
        fontFamily: 'Pretendard',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {buildSlideElement(ctx)}
    </div>
  );
}

export interface RenderedSlide {
  index: number;
  png: Buffer;
  width: number;
  height: number;
}

/** 한 장을 PNG로 렌더. scale=0.5면 540x675 미리보기 */
export async function renderSlidePng(
  deck: CardNewsDeck,
  design: CardNewsDesign,
  index: number,
  scale = 1,
): Promise<RenderedSlide> {
  const tree = buildSlideTree(deck, design, index);
  const svg = await satori(tree as ReactElement, {
    width: W,
    height: H,
    fonts: loadCardNewsFonts(),
  });
  const width = Math.round(W * scale);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0,0,0,0)',
    font: { loadSystemFonts: false },
  });
  const img = resvg.render();
  return {
    index,
    png: Buffer.from(img.asPng()),
    width: img.width,
    height: img.height,
  };
}

export async function renderDeckPngs(
  deck: CardNewsDeck,
  design: CardNewsDesign,
  scale = 1,
): Promise<RenderedSlide[]> {
  const out: RenderedSlide[] = [];
  for (let i = 0; i < deck.slides.length; i++) {
    out.push(await renderSlidePng(deck, design, i, scale));
  }
  return out;
}
