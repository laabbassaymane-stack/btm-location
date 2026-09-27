/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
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
