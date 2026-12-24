import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'

export default defineConfig({
  plugins: [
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
    port: 8080
  },
  preview: {
    port: 8080
  }
})
