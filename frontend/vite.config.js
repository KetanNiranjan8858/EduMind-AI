import { fileURLToPath } from 'node:url';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,
    fs: {
      allow: [
        searchForWorkspaceRoot(process.cwd()),
        fileURLToPath(new URL('../backend/src/utils/examScoring.js', import.meta.url)),
        fileURLToPath(new URL('../backend/src/utils/questionFrequency.js', import.meta.url)),
        fileURLToPath(new URL('../backend/src/utils/testQuestionPool.js', import.meta.url)),
        fileURLToPath(new URL('../backend/src/utils/accountEmail.js', import.meta.url))
      ]
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000'
      }
    }
  }
});
