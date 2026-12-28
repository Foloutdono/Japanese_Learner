// ── The app the footage is taken of (plan 283) ───────────────────
// Built for it (mode `footage`: no Supabase project, no service worker),
// served here as Vercel serves it, on an API of its own whose learner is
// scripts/footage_learner.py's, put back as kept. film.mjs films it and
// stills.mjs photographs it.
import { spawn, spawnSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, openSync, statSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONT = resolve(HERE, '../..')
const BACKEND = resolve(FRONT, '../backend')
const BUILD = join(HERE, '.build')
export const OUT = join(HERE, 'out')
export const USER = 'footage-learner'
const API_PORT = Number(process.env.FOOTAGE_API_PORT || 8131)
const WEB_PORT = Number(process.env.FOOTAGE_WEB_PORT || 5199)
export const WEB = `http://127.0.0.1:${WEB_PORT}`

const db = process.env.FOOTAGE_DATABASE_URL
if (!db) {
  console.error('FOOTAGE_DATABASE_URL is unset. See backend/scripts/footage_learner.py.')
  process.exit(1)
}
const python = process.env.FOOTAGE_PYTHON || (existsSync(join(BACKEND, '.venv/bin/python')) ? join(BACKEND, '.venv/bin/python') : 'python3')
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json' }
// The files, the app for any other path, and /api, /kanjivg and
// /exam-audio handed to the API.
const web = createServer((req, res) => {
  if (/^\/(api|kanjivg|exam-audio)(\/|$)/.test(req.url)) {
    const to = request({ host: '127.0.0.1', port: API_PORT, path: req.url, method: req.method, headers: req.headers }, r => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    })
    to.on('error', () => { res.writeHead(502); res.end() })
    req.pipe(to)
    return
  }
  let path = join(BUILD, decodeURIComponent(new URL(req.url, WEB).pathname))
  if (!path.startsWith(BUILD) || !existsSync(path) || statSync(path).isDirectory()) path = join(BUILD, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' })
  createReadStream(path).pipe(res)
})

/** The app built, once (again with `build`), and served. */
export async function up({ build = false } = {}) {
  mkdirSync(OUT, { recursive: true })
  if (build || !existsSync(join(BUILD, 'index.html'))) {
    log('building the app (mode footage)')
    const b = spawnSync('npx', ['vite', 'build', '--mode', 'footage', '--outDir', BUILD, '--emptyOutDir'], { cwd: FRONT, stdio: 'inherit' })
    if (b.status !== 0) process.exit(b.status ?? 1)
  }
  await new Promise(r => web.listen(WEB_PORT, '127.0.0.1', r))
}

// The learner put back as kept, and an API on it.
const env = { ...process.env, DATABASE_URL: db, DEV_USER_ID: USER, FOOTAGE_DATABASE_URL: db }
let api = null
export async function freshApi() {
  // One that died already (its port taken) sends no exit to wait for.
  if (api && api.exitCode == null && api.signalCode == null) { api.kill(); await new Promise(r => api.once('exit', r)) }
  const r = spawnSync(python, ['-m', 'scripts.footage_learner', '--restore', '--yes'], { cwd: BACKEND, env, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`the learner could not be restored:\n${r.stderr || r.stdout}`)
  // Its log goes to out/api.log: where a scene that stopped looks first.
  const apiLog = openSync(join(OUT, 'api.log'), 'a')
  api = spawn(python, ['-m', 'uvicorn', 'main:app', '--port', String(API_PORT), '--log-level', 'warning'], { cwd: BACKEND, env, stdio: ['ignore', apiLog, apiLog] })
  for (let i = 0; i < 120; i++) {
    const ok = await fetch(`http://127.0.0.1:${API_PORT}/api/profile`).then(r => r.ok, () => false)
    if (ok) return
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('the API did not start')
}

export function close() {
  if (api) api.kill()
  web.close()
}

// Stopped by hand, it takes its API with it: one left behind keeps the port.
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { close(); process.exit(1) })
