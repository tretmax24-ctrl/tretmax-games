import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'
import path from 'node:path'

export default defineConfig(({ mode }) => ({
  base: process.env.GITHUB_PAGES === 'true' ? '/tretmax-games/' : '/',
  plugins: [
    react(),
    ...(mode === 'analyze'
      ? [
          visualizer({
            filename: 'dist/stats.html',
            open: false,
            gzipSize: true,
            brotliSize: true,
          }),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replace(/\\/g, '/')
          if (!path.includes('/node_modules/')) return
          if (path.includes('/react/') || path.includes('/react-dom/') || path.includes('/scheduler/')) return 'react-vendor'
          if (path.includes('/react-router/') || path.includes('/@remix-run/')) return 'router-vendor'
          if (path.includes('/framer-motion/')) return 'motion-vendor'
          if (path.includes('/@tanstack/react-query/')) return 'query-vendor'
          if (path.includes('/@supabase/')) return 'supabase-vendor'
          if (path.includes('/lucide-react/')) return 'icons-vendor'
        },
      },
    },
  },
}))
