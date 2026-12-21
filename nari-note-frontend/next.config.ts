import type { NextConfig } from "next";

const imageHostname = process.env.NEXT_PUBLIC_IMAGE_HOSTNAME ?? "image.nari-note.com";

const nextConfig: NextConfig = {
  transpilePackages: ['react-markdown', 'remark-gfm', 'remark-breaks'],
  // 同じ LAN のスマホから dev サーバーを開けるようにする
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*', '100.*.*.*'],
  async headers() {
    const isolation = [
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
    ];
    return [
      // ブラウザ内の将棋エンジンが SharedArrayBuffer を使うので、研究盤だけクロスオリジン分離する（src/lib/CrossOriginIsolationReloader.tsx と同じページ）
      { source: '/playbooks/:id', headers: isolation },
      // 分離したページから作る Worker は、スクリプトの応答にも COEP が要る。本番の静的配信では public/_headers が付ける
      { source: '/engine/:path*', headers: isolation },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: imageHostname,
      },
    ],
  },
};

export default nextConfig;
