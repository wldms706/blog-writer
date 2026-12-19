/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  compress: true,
  // 카드뉴스 PNG 렌더(satori + resvg) — 네이티브 모듈은 번들 밖에서 로드
  serverExternalPackages: ['@resvg/resvg-js'],
  // 서버리스 함수에 한글 폰트 파일 포함 (Vercel 파일 트레이싱)
  outputFileTracingIncludes: {
    '/api/card-news/render': ['./src/assets/fonts/**/*'],
    '/api/card-news/render/slide': ['./src/assets/fonts/**/*'],
  },
};

module.exports = nextConfig;
