import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/infra/server.ts'],
	outDir: 'dist',
	target: 'es2022',

	format: ['esm'],
	clean: true,
});
