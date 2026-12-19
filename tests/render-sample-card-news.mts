/**
 * 카드뉴스 렌더 샘플 생성 스크립트
 *   npx tsx tests/render-sample-card-news.mts [출력폴더]
 * 기본 출력: ../../downloads/sample-card-news.png (첫 장) + 전체 세트
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderDeckPngs } from '../src/lib/card-news/render';
import { buildDemoDeck } from '../src/lib/card-news/prompts';
import { normalizeDesign } from '../src/lib/card-news/validate';

const outDir = process.argv[2] || path.join(process.cwd(), '..', '..', 'downloads', 'card-news-sample');
const singlePath = path.join(process.cwd(), '..', '..', 'downloads', 'sample-card-news.png');

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  const input = {
    shopName: '플러피뷰티',
    instagramId: '@fluffy.beauty',
    topic: '자연눈썹 콤보',
    painPoint: '하고 나서 어색할까 봐, 처음이라 뭐가 맞는지 막막, 오래 유지될지 걱정',
    highlight: '상담부터 사후 케어까지 1:1',
    offerDetail: '자연눈썹 콤보 18만원',
    cta: '네이버 예약',
    slideCount: 6,
    layout: 'editorial' as const,
    mood: 'serif' as const,
  };

  const deck = buildDemoDeck(input);

  const variants = [
    { name: 'editorial-terracotta', design: normalizeDesign({ ...input, layout: 'editorial', preset: 'terracotta', mood: 'serif' }) },
    { name: 'clean-cherry', design: normalizeDesign({ ...input, layout: 'clean', preset: 'cherry', mood: 'modern' }) },
    { name: 'impact-black', design: normalizeDesign({ ...input, layout: 'impact', preset: 'modern_black', mood: 'bold' }) },
    { name: 'editorial-cream', design: normalizeDesign({ ...input, layout: 'editorial', preset: 'cream_beige', mood: 'modern' }) },
    { name: 'clean-custom', design: normalizeDesign({ ...input, layout: 'clean', preset: 'custom', customBg: '#0F2430', customAccent: '#5FD3C4', mood: 'bold' }) },
  ];

  let firstSaved = false;
  for (const v of variants) {
    const rendered = await renderDeckPngs(deck, v.design, 1);
    for (const r of rendered) {
      const file = path.join(outDir, `${v.name}-${String(r.index + 1).padStart(2, '0')}.png`);
      fs.writeFileSync(file, r.png);
      if (!firstSaved) {
        fs.writeFileSync(singlePath, r.png);
        firstSaved = true;
      }
    }
    console.log(`${v.name}: ${rendered.length}장 (${rendered[0].width}x${rendered[0].height})`);
  }
  console.log('샘플 저장:', singlePath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
