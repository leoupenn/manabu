/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    // Exclude server-side only modules from client bundle
    if (!isServer) {
      config.resolve.fallback = { 
        fs: false, 
        net: false, 
        tls: false,
        'better-sqlite3': false,
        'bcrypt': false,
        'express': false,
        'socket.io': false,
        'ws': false
      };
    }
    return config;
  },
  // Exclude server directory from build
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3', 'bcrypt']
  },
  // Ensure server directory is not included in build
  pageExtensions: ['tsx', 'ts', 'jsx', 'js']
}

module.exports = nextConfig

