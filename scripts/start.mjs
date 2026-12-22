// Starts the backend and the website together: npm start. Ctrl+C stops both.
import { spawn, spawnSync } from 'node:child_process'

const both = ['api', 'dev'].map((script) => spawn(`npm run ${script}`, { stdio: 'inherit', shell: true }))

function stop(p) {
  if (p.exitCode !== null) return
  // On Windows kill() only ends the outer shell and leaves the server holding its port
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' })
  else p.kill()
}
// If one stops (or fails to start), stop the other too
for (const p of both)
  p.on('exit', (code) => {
    process.exitCode ||= code ?? 0
    both.forEach(stop)
  })
process.on('SIGINT', () => both.forEach(stop))
