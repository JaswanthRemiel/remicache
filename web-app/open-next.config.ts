import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Every page is prerendered at build time, so no incremental cache (R2/KV) is configured.
export default {
  ...defineCloudflareConfig(),
  // OpenNext would run `pnpm build`, which fails where pnpm exists only through corepack.
  // npm ships with Node and runs the same prebuild (content sync) and build scripts.
  buildCommand: 'npm run build',
};
