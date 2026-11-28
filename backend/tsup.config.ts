import { defineConfig } from 'tsup';
export default defineConfig({
  entry: ['src/server.ts', 'src/db/migrate.ts', 'src/db/seed.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Bundle the shared workspace package (TypeScript source) into the build output.
  noExternal: ['@karylle/shared'],
});
