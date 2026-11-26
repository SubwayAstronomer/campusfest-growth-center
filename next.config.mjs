/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/seed.json", "./lib/schema.sql"],
  },
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
