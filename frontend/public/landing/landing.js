// ── 辻 — the landing page's client script (plan 167) ──
// The page is whole without this file (frontend/landing/page.mjs draws
// every word and card); this turns the demos on, sets the page in
// motion and lets the footage in. Footage lives in a public Supabase
// Storage bucket, by file name (frontend/landing/README.md): a slot looks
// for its still first, and only a still that loads brings in a player,
// so an empty bucket shows the drawn screens and never a broken video.
//
// Motion follows DESIGN.md: everything arrives once, as it is reached;
// a reader who asks for reduced motion gets the fades and nothing that
// moves or loops (landing.css carries that half).

const data = JSON.parse(document.getElementById('landing-data').textContent)
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const canWatch = 'IntersectionObserver' in window

function el(tag, cls, text, attrs = {}) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text != null) node.textContent = text
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  return node
}

/** Whether the page wears Dream lake (page.mjs's head script, the footer's switch). */
const inDream = () => document.documentElement.dataset.skin === 'dream'

/** Play a class's animation again: take it off, let the box settle, put it back. */
function replay(node, cls) {
  node.classList.remove(cls)
  void node.offsetWidth
  node.classList.add(cls)
}

// ── Arrivals ──
// Each marked block arrives once, when a slice of it is on the screen;
// a figure inside it counts up as it does. .motion tells the stylesheet
// someone is watching, which retires its show-anyway fallback.
// The page's own: the language's locale, as strings.mjs writes the
// figures the count ends on (es-419 is the Latin-American Spanish).
const numbers = new Intl.NumberFormat({ fr: 'fr-FR', es: 'es-419' }[data.lang] || 'en-GB')

function countUp(node) {
  const to = Number(node.dataset.count)
  if (!to || reducedMotion.matches) return
  const start = performance.now()
  const tick = now => {
    const p = Math.min(1, (now - start) / 1100)
    node.textContent = numbers.format(Math.round(to * (1 - (1 - p) ** 3)))
    if (p < 1) requestAnimationFrame(tick)
  }
  node.textContent = numbers.format(0)
  requestAnimationFrame(tick)
}

function arrive(node) {
  node.classList.add('in')
  for (const figure of $$('[data-count]', node)) countUp(figure)
}

// A stop arrives as one: whichever of its blocks is reached first brings
// in the stop and every block of it already on the screen, in order, a
// beat apart (--at) -- the plate, the heading, then what it shows. A
// block further down a tall stop waits to be reached, as before. A
// section on a band arrives too: its band fades in as it is reached.
const blocks = $$('[data-reveal], [data-stagger], .sec')
if (canWatch) {
  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // Its first report comes on watching, however little of it shows.
      if (!entry.isIntersecting || entry.intersectionRatio < 0.12) continue
      const sec = entry.target.closest('.sec')
      if (sec && !sec.classList.contains('in')) {
        sec.classList.add('in')
        watcher.unobserve(sec)
        let k = 0
        for (const block of $$('[data-reveal], [data-stagger]', sec)) {
          if (block.classList.contains('in') || block.getBoundingClientRect().top > window.innerHeight) continue
          watcher.unobserve(block)
          block.style.setProperty('--at', `${k++ * 0.2}s`)
          arrive(block)
        }
        continue
      }
      watcher.unobserve(entry.target)
      if (entry.target !== sec) arrive(entry.target)
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
  for (const block of blocks) watcher.observe(block)
} else {
  blocks.forEach(arrive)
}
document.documentElement.classList.add('motion')

// Whatever loops stops while it is off the screen (landing.css, .is-away).
if (canWatch) {
  const away = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('is-away', !entry.isIntersecting)
  })
  for (const node of $$('.hero, .features, .way, .plate--line')) away.observe(node)
}

// ── The header ──
// Its rail is the reading's progress; once the hero's gate has scrolled
// away a small Embarquer stands in the header; the section being read
// is lit in the links, and its stop's sign on the page.
const top = $('[data-top]')
const topBoard = $('[data-top-board]')
let ticking = false

// The phone's language menu (plan 302) opens as a <details> on its own;
// a tap outside it, or Escape, closes it again.
const langMenu = $('[data-lmenu]')
if (langMenu) {
  document.addEventListener('click', event => {
    if (langMenu.open && !langMenu.contains(event.target)) langMenu.open = false
  })
  // Tabbing out of it closes it too, rather than leaving it over the page.
  langMenu.addEventListener('focusout', event => {
    if (langMenu.open && !langMenu.contains(event.relatedTarget)) langMenu.open = false
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !langMenu.open) return
    const inside = langMenu.contains(document.activeElement)
    langMenu.open = false
    if (inside) langMenu.querySelector('summary').focus()
  })
}

function onScroll() {
  if (ticking) return
  ticking = true
  requestAnimationFrame(() => {
    ticking = false
    const room = document.documentElement.scrollHeight - window.innerHeight
    top.style.setProperty('--progress', room > 0 ? Math.min(1, window.scrollY / room).toFixed(4) : '0')
  })
}
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

if (canWatch) {
  const gateWatch = new IntersectionObserver(([entry]) => {
    const past = !entry.isIntersecting && entry.boundingClientRect.top < 0
    top.classList.toggle('has-board', past)
    topBoard.tabIndex = past ? 0 : -1
    topBoard.setAttribute('aria-hidden', String(!past))
  })
  gateWatch.observe($('.hero__gate .gate'))

  const links = $$('[data-spy]')
  const stops = $$('[data-stop]')
  const sections = $$('.sec[id]')
  const reading = new Set()
  const spy = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) reading.add(entry.target.id)
      else reading.delete(entry.target.id)
    }
    const here = sections.find(section => reading.has(section.id))?.id
    for (const link of links) {
      if (link.dataset.spy === here) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    }
    for (const sign of stops) sign.classList.toggle('is-here', sign.dataset.stop === here)
  }, { rootMargin: '-40% 0px -55% 0px' })
  for (const section of sections) spy.observe(section)
}

// ── Boarding carries the page's language into the app ──
// The app reads the saved language first (src/LangContext.jsx); a
// visitor who read the English page boards in English unless they have
// already chosen otherwise there.
for (const link of $$('[data-board]')) {
  link.addEventListener('click', () => {
    try {
      if (!localStorage.getItem('lang')) localStorage.setItem('lang', data.lang)
    } catch { /* storage refused: the app falls back to the device's language */ }
  })
}

// ── Sound ──
// The demos sound as the app does: a card turned, a verdict given and
// its fare landing a beat after, a pick, a switch. The voices are the
// app's own recipes (voices.js, which `npm run landing` bundles from
// src/lib/audio/recipes.js), each event's shipped voice, through the
// app's own chain -- the voice's trim, its channel, the master. Only a
// press of the visitor's makes one: nothing sounds on arrival or on the
// page's own motion, the tabs turning by themselves included.
//
// The switch in the header is the app's mute (src/lib/audio/settings.js,
// same key, same origin), and the page plays at the app's volumes: a
// visitor who mutes here boards muted, and a learner who muted the app
// finds the page quiet.
const MUTE_KEY = 'jp-app-muted'
const VOLUME_KEY = 'jp-app-volumes'
const FARE_BEAT = 0.11     // src/lib/audio/chimes.js: the fare lands after the answer
const KANA_TRIM = 0.8      // settings.js BASE_GAIN.kana
const RETRIGGER_MS = 40    // voices.js: one sound per moment

const stored = key => { try { return localStorage.getItem(key) } catch { return null } }
let muted = stored(MUTE_KEY) === '1'
let voices = null
let loading = null
let audio = null
const lastPlayed = new Map()

function loadVoices() {
  loading ||= import('./voices.js')
    .then(() => { voices = globalThis.TsujiVoices })
    .catch(() => { loading = null })
  return loading
}

function volume(channel) {
  let saved = {}
  try { saved = JSON.parse(stored(VOLUME_KEY) ?? 'null') ?? {} } catch { /* the defaults */ }
  const level = n => (typeof n === 'number' ? Math.min(1, Math.max(0, n)) : 1)
  return level(saved.master) * level(saved[channel])
}

/** The one context and its buses, made on the visitor's first press
    (a context made before one is refused by the browser anyway, and a
    press the page makes itself -- the device switch as the window
    narrows -- is none). */
function wake() {
  if (!audio) {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return null
    const ctx = new Context()
    const master = ctx.createGain()
    master.connect(ctx.destination)
    audio = { ctx, master, buses: new Map() }
  }
  if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {})
  return audio
}

function bus(channel) {
  const { ctx, master, buses } = audio
  if (!buses.has(channel)) {
    const node = ctx.createGain()
    node.connect(master)
    buses.set(channel, node)
  }
  const node = buses.get(channel)
  node.gain.value = volume(channel)
  return node
}

/** An event's shipped voice (its first), `after` seconds on. */
function sound(key, { after = 0 } = {}) {
  if (muted || !voices) return
  const event = voices.VOICE_EVENTS.find(e => e.key === key)
  if (!event || !wake()) return
  const now = performance.now()
  if (now - (lastPlayed.get(key) ?? -Infinity) < RETRIGGER_MS) return
  lastPlayed.set(key, now)
  // The style's own voice, where Dream lake has one (plan 360).
  const voice = (inDream() && voices.DREAM_VOICES[key]) || event.variants[0]
  const out = voices.voiceOut(audio.ctx, bus(event.category), voices.voiceLevel(event, voice))
  voices.later(after, () => voice.play(audio.ctx, out))
}

// A kana card says its syllable as it turns, as the app's does: the kana
// deck's own clip, fetched ahead and decoded on the first play.
const clipBytes = new Map()
const clipBuffers = new Map()

function fetchClip(url) {
  if (!clipBytes.has(url)) {
    clipBytes.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null))
  }
  return clipBytes.get(url)
}

function playClip(url) {
  if (muted || !wake()) return
  if (!clipBuffers.has(url)) {
    clipBuffers.set(url, fetchClip(url)
      .then(bytes => (bytes ? audio.ctx.decodeAudioData(bytes.slice(0)) : null))
      .catch(() => null))
  }
  clipBuffers.get(url).then(buffer => {
    if (!buffer || muted) return
    const source = audio.ctx.createBufferSource()
    const trim = audio.ctx.createGain()
    source.buffer = buffer
    trim.gain.value = KANA_TRIM
    source.connect(trim)
    trim.connect(bus('kana'))
    source.onended = () => { source.disconnect(); trim.disconnect() }
    source.start()
  })
}

const soundSwitch = $('[data-sound]')
function showSound() {
  soundSwitch.setAttribute('aria-pressed', String(!muted))
}
soundSwitch.hidden = false
showSound()
soundSwitch.addEventListener('click', () => {
  muted = !muted
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0') } catch { /* this visit only */ }
  showSound()
  if (muted) return
  // The context on this press, while it is one; the switch's own sound
  // once the voices are in.
  wake()
  loadVoices().then(() => sound('toggle'))
})
// The app muted in another tab is the page muted too.
window.addEventListener('storage', event => {
  if (event.key !== MUTE_KEY) return
  muted = event.newValue === '1'
  showSound()
})

// Fetched once the page is idle, so the first card turned is heard; the
// kana clip once the trial is near.
function warm() {
  if (muted) return
  loadVoices()
  nearView($('[data-trial]'), () => {
    if (muted) return
    for (const card of data.cards) if (card.clip) fetchClip(card.clip)
  })
}
if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 3000 })
else window.setTimeout(warm, 1500)

// ── Press here ──
// Each demo's first step wears the app's cue ring (landing.css, .nudge)
// until it is answered: the card until it is turned, then the verdicts
// until one is given; the pace, a word, an answer until one is picked.
// A ring is never put back.
function nudge(node, on) {
  if (node) node.classList.toggle('nudge', on)
}
for (const node of $$('[data-nudge]')) nudge(node, true)

// ── Your line: the pace moves every arrival ──
function setRhythm(per, shown) {
  for (const button of $$('[data-per]')) {
    const on = Number(button.dataset.per) === per
    button.classList.toggle('on', on)
    button.setAttribute('aria-pressed', String(on))
  }
  for (const eta of $$('[data-eta]')) {
    eta.textContent = eta.getAttribute(`data-per-${per}`)
    if (shown) replay(eta, 'is-new')
  }
  $('[data-at]').textContent = data.at[per]
}

for (const button of $$('[data-per]')) {
  button.addEventListener('click', () => {
    sound('click-mode-selection')
    nudge($('[data-rhythms]'), false)
    setRhythm(Number(button.dataset.per), true)
  })
}
setRhythm(data.rhythm, false)

// ── The pass: the name typed beside it, and a lean toward the pointer ──
const passName = $('[data-pass-name]')
$('[data-pass-input]').addEventListener('input', event => {
  passName.textContent = event.target.value.trim() || data.passName
})

const tilt = $('[data-tilt]')
const pass = $('.pass', tilt)
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  tilt.addEventListener('pointermove', event => {
    if (reducedMotion.matches) return
    const box = tilt.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width - 0.5
    const y = (event.clientY - box.top) / box.height - 0.5
    tilt.classList.add('is-tilting')
    pass.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`)
    pass.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`)
  })
  tilt.addEventListener('pointerleave', () => {
    tilt.classList.remove('is-tilting')
    for (const prop of ['--rx', '--ry']) pass.style.removeProperty(prop)
  })
}

// ── The trial: flip, rate, the next card ──
// Both faces are in the page; the card turns between them, and after a
// rating it slides away and the next one arrives face up.
const trial = $('[data-trial]')
const flipBox = $('[data-card]', trial)
const front = $('.qcard--front', trial)
const back = $('.qcard--back', trial)
const rates = $$('[data-rate]', trial)
const live = $('[data-trial-live]', trial)
const gain = $('[data-xp-gain]', trial)
const rbar = $('.rbar', trial)
let at = 0
let xp = 0

function fill(card) {
  for (const node of $$('[data-face]', trial)) {
    const key = node.dataset.face
    if (key === 'band') node.style.width = `${card.progress * 100}%`
    else if (key === 'stage') {
      node.textContent = card.stageWord
      node.className = `qcard__stage st-${card.stage}`
    } else if (key === 'glyph') {
      node.textContent = card.glyph
      node.classList.toggle('serif', card.serif)
    } else node.textContent = card[key]
  }
  $('[data-trial-pos]', trial).textContent = data.trial.pos[at]
  $('[data-trial-kind]', trial).textContent = card.kind
  rates.forEach((button, k) => { $('.rbar__t', button).textContent = card.due[k] })
}

function facing(backUp) {
  flipBox.classList.toggle('is-flipped', backUp)
  front.inert = backUp
  back.setAttribute('aria-hidden', String(!backUp))
  for (const button of rates) button.disabled = !backUp
}

front.addEventListener('click', () => {
  const card = data.cards[at]
  sound('card-flip')
  if (card.clip) playClip(card.clip)
  if (front.classList.contains('nudge')) {
    nudge(front, false)
    nudge(rbar, xp === 0)
  }
  facing(true)
  live.textContent = `${card.glyph} · ${card.meaning}`
  flipBox.focus({ preventScroll: true })
})

rates.forEach((button, k) => {
  button.addEventListener('click', () => {
    // A rating plays the answer, the fare a beat after it, and the card
    // leaving, as the app's does (RatingBar, XpToast, CardTransition).
    // The bar is drawn worst-first: Correct and Easy are right.
    sound(k >= 2 ? 'correct' : 'wrong')
    sound('fare-tick', { after: FARE_BEAT })
    sound('card-transition')
    const wasHere = trial.contains(document.activeElement)
    nudge(rbar, false)
    xp += 1
    $('[data-xp]', trial).textContent = data.trial.xp[Math.min(xp, 5)]
    $('[data-xp-bar]', trial).style.width = `${34 + 12 * Math.min(xp, 5)}%`
    replay(button, 'is-pressed')
    replay(gain, 'is-on')
    for (const other of rates) other.disabled = true
    flipBox.classList.add('is-leaving')
    window.setTimeout(() => {
      at = (at + 1) % data.cards.length
      flipBox.classList.add('is-still')
      flipBox.classList.remove('is-leaving')
      facing(false)
      fill(data.cards[at])
      void flipBox.offsetWidth
      flipBox.classList.remove('is-still')
      replay(flipBox, 'is-arriving')
      button.classList.remove('is-pressed')
      if (wasHere) front.focus({ preventScroll: true })
    }, reducedMotion.matches ? 0 : 230)
  })
})

// ── The mock exam's question ──
// One answer, as on the paper: the first pick is marked, the card is
// answered (landing.css drops the options' hover on [data-answered]),
// and the options stay focusable but aria-disabled, so a later click,
// or Enter on the one still focused, changes nothing.
const exam = $('[data-exam]')
const verdict = $('[data-verdict]')
const options = $$('[data-opt]')
for (const option of options) {
  option.addEventListener('click', () => {
    if (exam.hasAttribute('data-answered')) return
    exam.setAttribute('data-answered', '')
    const picked = Number(option.dataset.opt)
    sound(picked === 0 ? 'correct' : 'wrong')
    nudge($('.exam__opts'), false)
    options.forEach((o, k) => {
      o.setAttribute('aria-disabled', 'true')
      o.classList.toggle('opt--right', k === 0)
      if (k === picked && picked !== 0) replay(o, 'opt--wrong')
    })
    verdict.textContent = picked === 0 ? data.exam.right : data.exam.wrong
  })
}

// ── The analyser: a word tapped, its entry beside it ──
// and its grammar point lit in the numbered list (none for a bare word).
const tokens = $$('[data-tok]')
const tokinfo = $('.tokinfo')
const points = $$('[data-point]')
for (const token of tokens) {
  token.addEventListener('click', () => {
    const picked = data.tokens[Number(token.dataset.tok)]
    sound('click-mode-selection')
    nudge(tokens[0], false)
    for (const other of tokens) {
      const on = other === token
      other.classList.toggle('tok--on', on)
      other.setAttribute('aria-pressed', String(on))
    }
    for (const field of $$('[data-ti]')) field.textContent = picked[field.dataset.ti]
    for (const point of points) point.classList.toggle('is-lit', Number(point.dataset.point) === picked.point)
    replay(tokinfo, 'is-new')
  })
}

// ── Questions: one answer open at a time where it stands in a card ──
// Where the open answer stands in a card of its own (landing.css: the
// desk, beside the questions, and a tall tablet, under them) one is
// open at a time and one stays open: the <details> share a name, so a
// browser closes the others on its own, this does it for one that does
// not, the open question's own summary closes nothing, and a window
// grown into that layout opens the first if none is. On a phone and a
// short tablet the answers open in their rows, each on its own: the
// name comes off, so opening a question never closes one above it and
// slides the tapped row up under the bar.
const faqs = $$('[data-faq]')
const inCard = window.matchMedia('(min-width: 1100px), (min-width: 720px) and (min-height: 1080px)')
function faqLayout() {
  if (!inCard.matches) {
    for (const faq of faqs) faq.removeAttribute('name')
    return
  }
  const open = faqs.filter(faq => faq.open)
  for (const faq of open.slice(1)) faq.open = false
  if (faqs.length && !open.length) faqs[0].open = true
  for (const faq of faqs) faq.setAttribute('name', 'faq')
}
for (const faq of faqs) {
  faq.addEventListener('toggle', () => {
    if (faq.open && inCard.matches) for (const other of faqs) if (other !== faq) other.open = false
  })
  $('summary', faq).addEventListener('click', event => {
    if (faq.open && inCard.matches) event.preventDefault()
  })
}
faqLayout()
inCard.addEventListener('change', faqLayout)

// ── Footage ──
const stills = new Map()

/** Whether `url` answers with an image: one request per still, kept. */
function still(url) {
  if (!stills.has(url)) {
    stills.set(url, new Promise(resolve => {
      const img = new Image()
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
      img.src = url
    }))
  }
  return stills.get(url)
}

function nearView(node, then) {
  if (!canWatch) return then()
  const seen = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) {
      seen.disconnect()
      then()
    }
  }, { rootMargin: '400px 0px' })
  seen.observe(node)
}

// ── The features, one by one ──
// A tab each; the frame shows the feature's drawn screen, and its clip
// over it once one is filmed. The tabs turn over by themselves, each
// run drawn under its tab (landing.css, tab-run), held while the pointer
// or the focus is on them or on the stage and while the block is off the
// screen, and
// stopped for good the moment the reader picks one. A drawn screen's run
// is seven seconds; a clip's is the clip, so the tab turns once the clip
// has played through.
const features = $('.features')
const tablist = $('[role="tablist"]', features)
const tabs = $$('[role="tab"]', features)
const panel = $('[role="tabpanel"]', features)
const frame = $('[data-frame]', features)
const screen = $('[data-clip]', features)
const mocks = $$('[data-mock]', screen)
let feature = 0
let device = 'phone'
let armed = false
let typer = 0

const turning = () => !features.classList.contains('is-manual')

// The clip's run: while the tabs turn, the line under the tab is the
// clip's progress (landing.css, .is-timed) and the clip plays once; its
// end turns the tab. Until it plays the run holds at its start. A clip
// that fails hands the run back to a drawn screen's seven seconds, and
// one that has not started after those seven turns the tab.
const CLIP_WAIT_MS = 7000
let following = 0
let stall = 0

function timed(video) {
  window.cancelAnimationFrame(following)
  window.clearTimeout(stall)
  features.classList.toggle('is-timed', Boolean(video))
  if (!video) return
  tablist.style.setProperty('--run', '0')
  const follow = () => {
    if (!video.isConnected) return
    if (video.duration) tablist.style.setProperty('--run', (video.currentTime / video.duration).toFixed(4))
    following = window.requestAnimationFrame(follow)
  }
  follow()
}

/** Start a clip, and give it a drawn screen's run to begin in. */
function start(video) {
  if (turning() && !video.dataset.untimed) {
    window.clearTimeout(stall)
    stall = window.setTimeout(() => {
      if (video.played.length) return
      video.dataset.untimed = 'true'
      // Its seven seconds are spent: on, unless the reader is on the block.
      if (features.classList.contains('is-hold')) timed(false)
      else pick((feature + 1) % tabs.length, 'auto')
    }, CLIP_WAIT_MS)
  }
  video.play().catch(error => {
    // A pause interrupting the start (the block went away) is no failure.
    if (error?.name === 'AbortError' || video.dataset.untimed || !video.isConnected) return
    video.dataset.untimed = 'true'
    timed(false)
  })
}

function stopTurning() {
  features.classList.add('is-manual')
  timed(false)
  const video = $('video', screen)
  if (video) video.loop = true
}
if (reducedMotion.matches) stopTurning()

/** The reading screen's field types its answer, and types it again. */
function typing() {
  window.clearTimeout(typer)
  const field = $('[data-mock="pratique"]:not([hidden]) .mk-field__typed', screen)
  if (!field) return
  field.dataset.full ||= field.textContent
  const full = field.dataset.full
  if (reducedMotion.matches) {
    field.textContent = full
    return
  }
  let i = 0
  const step = () => {
    if (!features.classList.contains('is-away')) {
      field.textContent = full.slice(0, i)
      i = i > full.length + 16 ? 0 : i + 1
    }
    typer = window.setTimeout(step, i > full.length ? 120 : 65)
  }
  step()
}

/** The kanji screen draws 駅 in its stroke order, and draws it again. */
let drawer = 0
function drawing() {
  window.clearInterval(drawer)
  const box = $('[data-mock="kanji"]:not([hidden]) .mk-strokes', screen)
  if (!box || reducedMotion.matches) return
  const run = () => { if (!features.classList.contains('is-away')) replay(box, 'is-drawing') }
  run()
  drawer = window.setInterval(run, 6500)
}

let clipAsked = 0
async function loadClip() {
  const asked = ++clipAsked
  $('video', screen)?.remove()
  $('.clip__play', screen)?.remove()
  $('.clip__still', screen)?.remove()
  timed(false)
  if (!armed) return
  const f = data.features[feature]
  const form = device === 'desk' ? '-desk' : ''
  // Dream lake shows the app in Dream lake: photographed at the hour the
  // page is in, and its clip, of the same screen, over the photograph.
  const hour = document.documentElement.dataset.theme === 'light' ? 'day' : 'night'
  if (inDream()) {
    const shot = el('img', 'clip__still', null, { alt: '', decoding: 'async' })
    shot.addEventListener('error', () => shot.remove())
    shot.src = `${data.app}/${f.id}${form}-${hour}.webp`
    screen.append(shot)
    features.classList.add('is-filmed')
    if (!data.dreamClips[device === 'desk' ? 'desk' : 'phone']) return
  }
  const base = `${data.media}/${f.id}${inDream() ? `-dream-${data.lang}-${hour}` : ''}${form}`
  // Another tab, device, hour or style asked for meanwhile: that one's.
  if (!(await still(`${base}.jpg`)) || asked !== clipAsked) return
  const video = el('video', null, null, { muted: '', playsinline: '', preload: 'metadata', poster: `${base}.jpg`, 'aria-label': f.name })
  video.muted = true
  // Once through while the tabs turn; round and round once they stop.
  video.loop = !turning()
  video.append(el('source', null, null, { src: `${base}.mp4`, type: 'video/mp4' }))
  video.addEventListener('error', () => {
    // A clip already replaced has no run left to hand back.
    if (!video.isConnected) return
    video.remove()
    if (!video.dataset.untimed) timed(false)
  }, true)
  video.addEventListener('ended', () => {
    // The reader on the block, or a pick since: the clip again. Else on.
    if (!turning()) video.loop = true
    if (!turning() || features.classList.contains('is-hold')) video.play().catch(() => {})
    else pick((feature + 1) % tabs.length, 'auto')
  })
  screen.append(video)
  features.classList.add('is-filmed')
  if (reducedMotion.matches) {
    const play = el('button', 'clip__play', null, { type: 'button', 'aria-label': f.play })
    play.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>'
    play.addEventListener('click', () => { play.remove(); video.controls = true; video.play().catch(() => {}) })
    screen.append(play)
    return
  }
  if (turning()) timed(video)
  // Off the screen it waits, as the run does, and starts once it is back.
  if (features.classList.contains('is-away')) video.dataset.away = 'true'
  else start(video)
}

function pick(k, how) {
  // The reader's pick is heard; the tabs turning by themselves are not.
  if (how !== 'auto') {
    sound('click-mode-selection')
    stopTurning()
  }
  feature = k
  tabs.forEach((tab, j) => {
    const on = j === k
    tab.setAttribute('aria-selected', String(on))
    tab.tabIndex = on ? 0 : -1
  })
  if (how === 'key') tabs[k].focus()
  // A row of chips on a phone: bring the new one into its row's view
  // without moving the page.
  if (how !== 'click' && tablist.scrollWidth > tablist.clientWidth) {
    const tab = tabs[k]
    tablist.scrollTo({ left: tab.offsetLeft - (tablist.clientWidth - tab.offsetWidth) / 2, behavior: reducedMotion.matches ? 'auto' : 'smooth' })
  }
  const f = data.features[k]
  panel.setAttribute('aria-labelledby', tabs[k].id)
  panel.style.setProperty('--c', f.line)
  mocks.forEach((mock, j) => { mock.hidden = j !== k })
  // The stage's label: the feature's roundel and name, its line, and
  // what the clip shows.
  $('[data-clip-glyph]', panel).textContent = f.glyph
  $('[data-clip-name]', panel).textContent = f.name
  $('[data-clip-line]', panel).textContent = f.says
  $('[data-clip-what]', panel).textContent = f.what
  loadClip()
  typing()
  drawing()
}

tabs.forEach((tab, k) => {
  tab.addEventListener('click', () => pick(k, 'click'))
  tab.addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    const to = step != null ? (k + step + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null
    if (to == null) return
    event.preventDefault()
    pick(to, 'key')
  })
})

tablist.addEventListener('animationend', event => {
  if (event.animationName !== 'tab-run' || features.classList.contains('is-manual')) return
  pick((feature + 1) % tabs.length, 'auto')
})
// Held while the pointer is on the tabs or the stage, not on the
// heading beside them; the focus can only be on those.
const hold = on => () => features.classList.toggle('is-hold', on)
for (const part of [tablist, panel]) {
  part.addEventListener('pointerenter', hold(true))
  part.addEventListener('pointerleave', hold(false))
}
features.addEventListener('focusin', hold(true))
features.addEventListener('focusout', event => { if (!features.contains(event.relatedTarget)) features.classList.remove('is-hold') })

// A clip stops while the block is off the screen, as the run does, and
// goes on from there once it is back.
if (canWatch) {
  new IntersectionObserver(([entry]) => {
    const video = $('video', screen)
    if (!video) return
    if (!entry.isIntersecting) {
      window.clearTimeout(stall)
      if (!video.paused) {
        video.pause()
        video.dataset.away = 'true'
      }
    } else if (video.dataset.away) {
      delete video.dataset.away
      start(video)
    }
  }).observe(features)
}

for (const button of $$('[data-device]')) {
  button.addEventListener('click', () => {
    sound('toggle')
    device = button.dataset.device
    for (const other of $$('[data-device]')) {
      const on = other === button
      other.classList.toggle('on', on)
      other.setAttribute('aria-pressed', String(on))
    }
    frame.dataset.frame = device
    // The stage lays its label beside a phone, over a computer (landing.css).
    panel.classList.toggle('is-desk', device === 'desk')
    stopTurning()
    loadClip()
  })
}

// Only the desk shows the Computer switch; a phone keeps phone clips.
window.matchMedia('(min-width: 1100px)').addEventListener('change', event => {
  if (!event.matches && device === 'desk') $('[data-device="phone"]').click()
})

typing()
nearView(features, () => { armed = true; loadClip() })

// ── The style ──
// The page opens in Dream lake, or in the station where the device keeps
// the app in it; the footer's switch changes both, kept as the app keeps
// its own (src/stores/skin.js: the device's key, and the account hears of
// it at the next boot).
const looks = $('[data-looks]')
function markLook() {
  for (const button of $$('[data-look]', looks)) {
    const on = (button.dataset.look === 'dream') === inDream()
    button.classList.toggle('on', on)
    button.setAttribute('aria-pressed', String(on))
  }
}
looks.hidden = false
markLook()
for (const button of $$('[data-look]', looks)) {
  button.addEventListener('click', () => {
    if (button.classList.contains('on')) return
    const root = document.documentElement
    root.dataset.skin = button.dataset.look
    try {
      window.localStorage.setItem('jp-skin', button.dataset.look)
      window.localStorage.setItem('jp-skin-pending', '1')
    } catch { /* private mode: this page only */ }
    $('meta[name="theme-color"]')?.setAttribute('content', window.getComputedStyle(root).getPropertyValue('--chrome').trim())
    markLook()
    sound('toggle')
    loadClip()
  })
}

// The overview presentation: hidden until its still is in the bucket
// (or its date is in config.mjs), then a player on the first press.
const section = $('[data-presentation]')
const player = $('.player', section)
const src = player.dataset.src
const startAt = Number(new URLSearchParams(window.location.search).get('t')) || 0
let film = null

function open(at) {
  if (!film) {
    film = el('video', null, null, { controls: '', playsinline: '', preload: 'metadata', poster: `${src}.jpg`, crossorigin: 'anonymous' })
    film.append(el('source', null, null, { src: `${src}.mp4`, type: 'video/mp4' }))
    // The subtitles there are (config.mjs's PRESENTATION.captions), the
    // page's own on, or the English where the page's has no file yet.
    const shown = data.captions.some(([code]) => code === data.lang) ? data.lang : 'en'
    for (const [lang, label] of data.captions) {
      film.append(el('track', null, null, {
        kind: 'subtitles', srclang: lang, src: `${src}.${lang}.vtt`, label,
        ...(lang === shown ? { default: '' } : {}),
      }))
    }
    player.append(film)
    player.classList.add('player--on')
    film.focus()
  }
  if (at) film.currentTime = at
  film.play().catch(() => {})
}

$('[data-play]', player).addEventListener('click', () => open(startAt))
for (const chapter of $$('[data-seek]', player)) {
  chapter.addEventListener('click', () => open(Number(chapter.dataset.seek)))
}

if (section.hidden) {
  const reveal = () => still(`${src}.jpg`).then(found => {
    if (!found) return
    section.hidden = false
    $('[data-watch]').hidden = false
  })
  if ('requestIdleCallback' in window) window.requestIdleCallback(reveal)
  else window.setTimeout(reveal, 1200)
}
