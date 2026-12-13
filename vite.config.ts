import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { radarApi } from './server/vitePlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // radarApi: consulta ao Google Ads no servidor local, com cache em .cache/buscas.
  plugins: [react(), radarApi()],
  // O MapLibre 6 carrega seu worker por URL relativa ao próprio pacote;
  // a pré-otimização do Vite quebraria esse caminho em desenvolvimento.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas em arquivos próprios: baixam em paralelo e ficam em cache entre versões do app.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('maplibre-gl')) return 'mapa'
          if (/[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'animacao'
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id) && !id.includes('server')) return 'react'
          return undefined
        },
      },
    },
  },
})
