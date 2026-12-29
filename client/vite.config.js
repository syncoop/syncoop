import { generate } from './scripts/public-site.mjs'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'

// The assistants and the calendar applications use the address of the website, as in the Caddyfile
const { VITE_API_BASE: target } = process.env
const proxy = target?.startsWith('http') ? Object.fromEntries(['^/mcp$', '^/oauth/', '^/\\.well-known/oauth-', '^/caldav(/|$)', '^/\\.well-known/caldav$'].map(path => [path, { target }])) : undefined

export default defineConfig({
  plugins: [
    {
      name: 'syncoop-public-pages',
      generateBundle () {
        for (const [fileName, source] of generate()) this.emitFile({ type: 'asset', fileName, source })
      },
      configureServer (server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0].slice(1)
          if (!['fr', 'sitemap.xml', 'robots.txt'].includes(path) && !path.startsWith('fr/')) return next()
          const file = path.startsWith('fr') ? path.replace(/[/]?$/, '/index.html') : path
          const content = generate().get(file)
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
