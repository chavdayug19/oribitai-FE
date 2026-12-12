import type { NextConfig } from "next";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5050";
const nextConfig: NextConfig = {
  // same-origin passthrough so browser downloads keep their filename + extension
  async rewrites() {
    return [{ source: "/dl/:path*", destination: `${API}/api/:path*` }];
  },
};
export default nextConfig;
