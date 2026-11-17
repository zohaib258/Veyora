/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@veyora/types', '@veyora/contracts'],
};

export default nextConfig;
