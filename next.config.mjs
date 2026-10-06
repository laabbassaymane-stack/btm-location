/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the local integration test server separate from the normal preview.
  ...(process.env.BTM_TEAM_TEST === '1' ? { distDir: '.next/team-tests' } : {}),
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    '/api/gestion/guide': ['./assets/guides/Guide_formation_BTM_DRIVE.pdf'],
  },
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      { source: '/vehicules/toyota-yaris', destination: '/vehicules/hyundai-accent', permanent: true },
      { source: '/vehicules/peugeot-2008', destination: '/vehicules/peugeot-208', permanent: true },
    ]
  },
}

export default nextConfig
