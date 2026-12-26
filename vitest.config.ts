import path from 'node:path';

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		cloudflareTest(async () => ({
			miniflare: {
				bindings: {
					SETUP_CODE: 'test-setup-code',
					TEST_MIGRATIONS: await readD1Migrations(path.join(import.meta.dirname, 'migrations'))
				}
			},
			remoteBindings: false,
			wrangler: { configPath: './wrangler.jsonc' }
		}))
	]
});
