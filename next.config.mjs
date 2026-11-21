/** @type {import('next').NextConfig} */
const nextConfig = {
  // Only the contract entry points are registered as routes in this edition.
  pageExtensions: ['contract.tsx', 'contract.ts'],
  // Keep the local integration test server separate from the normal preview.
  ...(process.env.BTM_TEAM_TEST === '1' ? { distDir: '.next/team-tests' } : {}),
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    '/api/gestion/issued-contracts': ['./public/contracts/*.png', './node_modules/@fontsource/noto-sans/files/*.woff', './node_modules/@fontsource/noto-sans-arabic/files/*.woff'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
}

export default nextConfig
