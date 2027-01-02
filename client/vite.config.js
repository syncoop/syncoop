import { generate } from './scripts/public-site.mjs'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'

// The assistants and the calendar applications use the address of the website, as in the Caddyfile
const { VITE_API_BASE: target = 'http://localhost:4000' } = loadEnv(process.env.NODE_ENV || 'development', process.cwd(), 'VITE_API_BASE')
const enabled = process.env.VITE_DEMO_ENABLED === 'true'
const proxy = target?.startsWith('http') ? Object.fromEntries(['^/captcha/', '^/agence/', '^/mcp$', '^/oauth/', '^/\\.well-known/oauth-', '^/ca(?:l|rd)dav(/|$)', '^/\\.well-known/ca(?:l|rd)dav$'].map(path => [path, { target }])) : undefined
// Caddy strips the public /api prefix before forwarding to Express.
if (proxy) proxy['^/api/v1(?:/|$)'] = { target, rewrite: path => path.slice(4) }

const landing = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/home', 'index.html'], ['/about', 'about.html'], ['/help', 'help.html'], ['/tarifs', 'tarifs.html']])
function redirectOldDemo (server) {
  server.middlewares.use((req, res, next) => {
    if (!/^\/fr\/demonstration(?:\/(?:index\.html)?)?$/.test(req.url.split('?')[0])) return next()
    res.writeHead(301, { Location: '/fr/' })
    res.end()
  })
}

export default defineConfig({
  plugins: [
    {
      name: 'syncoop-public-pages',
      generateBundle: {
        order: 'post',
        handler (_, bundle) {
          const index = String(bundle['index.html'].source)
          this.emitFile({ type: 'asset', fileName: 'app.html', source: index.replace('</head>', '<meta name="robots" content="noindex"></head>') })
          const assets = index.match(/<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>/g)
          if (!assets?.some(tag => tag.startsWith('<script'))) throw new Error('Missing Vue entry point')
          for (const [fileName, content] of generate(enabled)) {
            const source = content.replace('</head>', '<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/icon-192.png"><meta name="theme-color" content="#1976D2">' + assets.join('') + '</head>')
            if (fileName === 'index.html') bundle[fileName].source = source
            else this.emitFile({ type: 'asset', fileName, source })
          }
        }
      },
      configurePreviewServer (server) {
        redirectOldDemo(server)
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0]
          const file = landing.get(path)
          if (file) req.url = '/' + file
          else if (!/^\/(?:fr|agence|captcha|api)(?:\/|$)/.test(path) && !path.includes('.') && req.headers.accept?.includes('text/html')) req.url = '/app.html'
          next()
        })
      },
      configureServer (server) {
        redirectOldDemo(server)
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0].slice(1)
          const page = landing.get('/' + path)
          if (!page && !['fr', 'sitemap.xml', 'robots.txt'].includes(path) && !path.startsWith('fr/')) return next()
          const file = page || (path.startsWith('fr') ? path.replace(/[/]?$/, '/index.html') : path)
          const content = generate(enabled).get(file)?.replace('</head>', '<script type="module" src="/src/main.js"></script></head>')
          if (!content) return next()
          const type = file.endsWith('.xml') ? 'application/xml' : file.endsWith('.txt') ? 'text/plain' : 'text/html'
          res.setHeader('Content-Type', type + '; charset=utf-8')
          res.end(content)
        })
      }
    },
    vue(),
    vuetify({ autoImport: true })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  optimizeDeps: {
    // The components are imported on demand: bundling them as they are discovered would reload the page while browsing
    exclude: ['vuetify']
  },
  server: {
    port: 8080,
    proxy
  },
  preview: {
    port: 8080,
    proxy
  }
})
