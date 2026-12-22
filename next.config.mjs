/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  // Emits /dashboard/index.html, which any static host (and the service worker) can serve.
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
