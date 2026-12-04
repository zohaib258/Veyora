const apiOrigin = process.env.VEYORA_API_ORIGIN?.trim();
if (apiOrigin) {
  const parsed = new URL(apiOrigin);
  if (parsed.protocol !== 'https:' || parsed.origin !== apiOrigin) {
    throw new Error('VEYORA_API_ORIGIN must be an HTTPS origin without a path.');
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(process.env.VEYORA_CONNECTED_DEV === '1'
    ? { distDir: '.next-connected-' + (process.env.VEYORA_WEB_PORT ?? '3000') }
    : {}),
  agentRules: false,
  transpilePackages: ['@veyora/types', '@veyora/contracts'],
  ...(apiOrigin
    ? {
        async rewrites() {
          return [{ source: '/api/v1/:path*', destination: apiOrigin + '/api/v1/:path*' }];
        },
      }
    : {}),
};

export default nextConfig;
