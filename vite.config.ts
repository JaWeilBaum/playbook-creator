import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// The page handles a GitHub token: in production allow only our own files and api.github.com.
const csp: Plugin = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src https://api.github.com; base-uri 'none'; form-action 'none'" />`,
    ),
};

// base './' keeps asset paths relative, so the app works under any Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [csp, react(), tailwindcss()],
  // `@/x` → `src/x` (kept in sync with `paths` in tsconfig.json).
  resolve: { alias: { '@': decodeURIComponent(new URL('./src', import.meta.url).pathname) } },
  // Split vendor code out of the app chunk (keeps every chunk under 500 kB and lets
  // browsers cache the libraries across app releases). All chunks stay same-origin files.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 2 },
            { name: 'vendor', test: /node_modules/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    projects: [
      // Plain .ts tests run in node; UI .ts tests opt into jsdom with a file comment.
      { extends: true, test: { name: 'unit', include: ['tests/**/*.test.ts'], environment: 'node' } },
      // React component and hook tests (.tsx) always run in jsdom.
      {
        extends: true,
        test: { name: 'react', include: ['tests/**/*.test.tsx'], environment: 'jsdom', setupFiles: ['tests/setup-react.ts'] },
      },
    ],
  },
});
