import { defineConfig } from 'vite';

/**
 * Dev-only middleware that disables browser caching and conditional 304 revalidation
 * on HTML, CSS, and JS modules so normal F5 refresh always loads latest changes.
 * Not executed during `vite build` (production hashed asset caching is preserved).
 */
function devNoCachePlugin() {
  return {
    name: 'medassist-dev-no-cache',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api')) {
          delete req.headers['if-none-match'];
          delete req.headers['if-modified-since'];
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
          res.setHeader('Surrogate-Control', 'no-store');
        }
        next();
      });
    }
  };
}

export default defineConfig(({ command }) => ({
  plugins: command === 'serve' ? [devNoCachePlugin()] : [],
  server: {
    port: 5173,
    host: true,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0'
    },
    hmr: {
      overlay: true
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      }
    }
  }
}));
