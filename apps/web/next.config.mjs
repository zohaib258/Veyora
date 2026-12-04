/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(process.env.VEYORA_CONNECTED_DEV === '1'
    ? { distDir: '.next-connected-' + (process.env.VEYORA_WEB_PORT ?? '3000') }
    : {}),
  agentRules: false,
  transpilePackages: ['@veyora/types', '@veyora/contracts'],
};

export default nextConfig;
