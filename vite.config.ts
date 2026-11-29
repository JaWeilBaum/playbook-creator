import { defineConfig, type Plugin } from 'vite';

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
export default defineConfig({ base: './', plugins: [csp] });
