import fs from 'node:fs';
import path from 'node:path';
import type { Font } from 'satori';

let cachedFonts: Font[] | null = null;

/**
 * 카드뉴스 PNG 렌더용 한글 폰트.
 * - Pretendard: 본문·모던/임팩트 제목 (Regular 400 ~ Black 900)
 * - Gowun Batang: 감성 세리프 제목
 * - DM Serif Display: 영문 세리프 액센트 (사이트 제목과 동일한 폰트)
 */
export function loadCardNewsFonts(): Font[] {
  if (cachedFonts) return cachedFonts;
  const dir = path.join(process.cwd(), 'src', 'assets', 'fonts');
  const read = (file: string) => fs.readFileSync(path.join(dir, file));

  cachedFonts = [
    { name: 'Pretendard', data: read('Pretendard-Regular.otf'), weight: 400, style: 'normal' },
    { name: 'Pretendard', data: read('Pretendard-SemiBold.otf'), weight: 600, style: 'normal' },
    { name: 'Pretendard', data: read('Pretendard-Bold.otf'), weight: 700, style: 'normal' },
    { name: 'Pretendard', data: read('Pretendard-ExtraBold.otf'), weight: 800, style: 'normal' },
    { name: 'Pretendard', data: read('Pretendard-Black.otf'), weight: 900, style: 'normal' },
    { name: 'Gowun Batang', data: read('GowunBatang-Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'Gowun Batang', data: read('GowunBatang-Bold.ttf'), weight: 700, style: 'normal' },
    { name: 'DM Serif Display', data: read('DMSerifDisplay-Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'DM Serif Display', data: read('DMSerifDisplay-Italic.ttf'), weight: 400, style: 'italic' },
  ];
  return cachedFonts;
}
