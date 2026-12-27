// ── 辞書 — the reference in Vite (plan 365) ────────────────────────
// The web build writes the reference beside the app (4,000 pages, too
// many to commit and each one made of content that is), and the dev
// server draws the page it is asked for. Neither the native shell's
// bundle nor a test's server has any of it.
//
// The generator is loaded by its address, not bundled into the config:
// it reads the decks, and nothing else that loads vite.config.js should.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const load = () => import(new URL('./site.mjs', import.meta.url).href).then(m => m.referenceSite())

const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', xml: 'application/xml' }

export function reference(mode) {
  let out = null
  return {
    name: 'tsuji:reference',
    configResolved(config) { out = resolve(config.root, config.build.outDir) },
    async writeBundle() {
      if (mode !== 'production') return
      const { files } = await load()
      for (const [path, text] of files) {
        const to = join(out, path)
        mkdirSync(dirname(to), { recursive: true })
        writeFileSync(to, text())
      }
      this.info?.(`the reference: ${files.size} files`)
    },
    configureServer(server) {
      if (mode === 'test') return
      server.middlewares.use(async (req, res, next) => {
        const path = req.url.split('?')[0]
        // Only what could be the reference's: the app's own requests
        // never wait for the decks to be read.
        if (!/^\/(en|fr|es|id|reference|404\.html|sitemap-)/.test(path)) return next()
        try {
          const { files, addresses } = await load()
          const text = files.get(addresses.get(path.replace(/\/$/, '')) ?? path)
          // Under a language and no page of ours: the deployment's 404.
          if (!text && /^\/(en|fr|es|id)\/./.test(path)) {
            res.statusCode = 404
            res.setHeader('Content-Type', `${TYPES.html}; charset=utf-8`)
            return res.end(files.get('/404.html')())
          }
          if (!text) return next()
          res.setHeader('Content-Type', `${TYPES[path.split('.').at(-1)] ?? TYPES.html}; charset=utf-8`)
          res.end(text())
        } catch (error) { next(error) }
      })
    },
  }
}
