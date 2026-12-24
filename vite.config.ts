import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const isSingleFile = process.env.SINGLEFILE === '1';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false
  },
  build: {
    reportCompressedSize: false,
    ...(isSingleFile
      ? {
          cssCodeSplit: false,
          assetsInlineLimit: 100000000,
          rollupOptions: {
            output: {
              format: 'iife',
              inlineDynamicImports: true
            }
          }
        }
      : {})
  }
});
