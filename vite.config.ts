import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-global-config-writer',
      configureServer(server) {
        server.middlewares.use('/__api/save-global-config', (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405
            res.end('Method Not Allowed')
            return
          }
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body)
              const targetPath = path.resolve(process.cwd(), 'public/data/global-config.json')
              fs.writeFileSync(targetPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8')
              res.setHeader('Content-Type', 'application/json')
              res.statusCode = 200
              res.end(JSON.stringify({ ok: true }))
            } catch (e: any) {
              res.statusCode = 400
              res.end(JSON.stringify({ ok: false, error: e?.message || 'Invalid JSON' }))
            }
          })
        })
      },
    },
  ],
})
