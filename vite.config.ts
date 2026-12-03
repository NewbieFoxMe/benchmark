import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'charts', test: /node_modules\/chart\.js/ },
            { name: 'radix', test: /node_modules\/(radix-ui|@radix-ui|lucide-react)/ },
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)/ },
          ],
        },
      },
    },
  },
});
