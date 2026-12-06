import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Every page is prerendered at build time, so no incremental cache (R2/KV) is configured.
export default defineCloudflareConfig();
