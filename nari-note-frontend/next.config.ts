import type { NextConfig } from "next";

const imageHostname = process.env.NEXT_PUBLIC_IMAGE_HOSTNAME ?? "image.nari-note.com";

const nextConfig: NextConfig = {
  transpilePackages: ['react-markdown', 'remark-gfm', 'remark-breaks'],
  // 同じ LAN のスマホから dev サーバーを開けるようにする
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*', '100.*.*.*'],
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
