import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 3001, open: true }, // 3000 is reserved for the presentation copy in ../recook-presentation
})
