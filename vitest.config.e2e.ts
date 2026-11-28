import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';
export default defineConfig({
	plugins: [tsconfigPaths()],
	test: {
		include: ['test/e2e/**/*.spec.ts'],
		setupFiles: ['test/e2e/setup.ts'],
		globals: true,
		fileParallelism: false,
		testTimeout: 15000,
		hookTimeout: 30000,
	},
});
