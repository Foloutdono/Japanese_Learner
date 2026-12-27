import { describe, it, expect } from 'vitest'
import { ARRIVAL_KEY, PAGES, REFERRAL_KEY, SOURCES, arrivalPage, arrivalSource, classify, noteArrival, noteReferral, referralSuggestion } from './arrival'
import { arrivalScript } from '../../landing/page.mjs'
import { VALUES } from './track'

// 入口 (plan 313): the door a learner came in by, as one closed class.

const memory = (seed = {}) => {
  const kept = new Map(Object.entries(seed))
  return {
    getItem: key => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    kept,
  }
}

describe('classify', () => {
  it('reads the posts’ own ?src= first', () => {
    expect(classify({ src: 'tiktok', ref: 'www.google.com' })).toBe('tiktok')
    expect(classify({ src: 'ig' })).toBe('instagram')
    expect(classify({ src: 'yt' })).toBe('youtube')
  })

  it('reads the class of the host that sent the visitor, never more', () => {
    expect(classify({ ref: 'www.tiktok.com' })).toBe('tiktok')
    expect(classify({ ref: 'l.instagram.com' })).toBe('instagram')
    expect(classify({ ref: 'm.youtube.com' })).toBe('youtube')
    expect(classify({ ref: 'www.reddit.com' })).toBe('reddit')
    expect(classify({ ref: 'www.google.fr' })).toBe('search')
    expect(classify({ ref: 'duckduckgo.com' })).toBe('search')
    expect(classify({ ref: 'www.qwant.com' })).toBe('search')
    expect(classify({ ref: 'com.google.android.googlequicksearchbox' })).toBe('search')
    expect(classify({ ref: 't.co' })).toBe('other')
  })

  it('tells an assistant from a search engine, Gemini from Google (plan 365)', () => {
    for (const ref of ['chatgpt.com', 'chat.openai.com', 'www.perplexity.ai', 'claude.ai', 'gemini.google.com', 'copilot.microsoft.com', 'chat.mistral.ai']) {
      expect(classify({ ref }), ref).toBe('assistant')
    }
    expect(classify({ src: 'assistant' })).toBe('assistant')
    expect(classify({ ref: 'www.bing.com' })).toBe('search')
    // Hosts that only end alike, and Google's own that are no search.
    for (const ref of ['notclaude.ai', 'thankyou.com', 'mail.google.com', 'docs.google.com']) expect(classify({ ref }), ref).toBe('other')
  })

  it('takes a sign-in for no arrival, in a note made before it knew (plan 365)', () => {
    for (const ref of ['accounts.google.com', 'accounts.google.fr', 'accounts.youtube.com', 'appleid.apple.com', 'abcdefgh.supabase.co']) {
      expect(classify({ src: null, ref }), ref).toBe('direct')
      expect(classify({ src: null, ref }, true), ref).toBe('store')
    }
  })

  it('names the store for the native app, and direct when nothing is known', () => {
    expect(classify(null, true)).toBe('store')
    expect(classify(null)).toBe('direct')
    expect(classify({ src: 'newsletter' })).toBe('other')
  })

  it('only ever answers a value the trail accepts', () => {
    const notes = [null, { src: 'tt' }, { ref: 'example.org' }, { src: 'x' }, { ref: 'www.bing.com' }]
    for (const note of notes) {
      expect(SOURCES).toContain(classify(note))
      expect(SOURCES).toContain(classify(note, true))
    }
  })
})

describe('noteArrival', () => {
  it('keeps the first arrival, not the last', () => {
    const storage = memory()
    noteArrival({ search: '?src=TikTok', referrer: 'https://www.tiktok.com/@tsuji', storage })
    noteArrival({ search: '', referrer: 'https://www.google.com/', storage })
    expect(JSON.parse(storage.getItem(ARRIVAL_KEY))).toEqual({ src: 'tiktok', ref: 'www.tiktok.com', page: null })
    expect(arrivalSource({ storage })).toBe('tiktok')
  })

  it('keeps the host, never the page that sent the visitor', () => {
    const storage = memory()
    noteArrival({ referrer: 'https://www.reddit.com/r/LearnJapanese/comments/abc/my_post/', storage })
    expect(storage.getItem(ARRIVAL_KEY)).not.toContain('LearnJapanese')
    expect(arrivalSource({ storage })).toBe('reddit')
  })

  it('takes the app’s own pages for no arrival at all', () => {
    const storage = memory()
    noteArrival({ referrer: 'https://www.tsuji.app/', storage })
    expect(storage.getItem(ARRIVAL_KEY)).toBeNull()
    expect(arrivalSource({ storage })).toBe('direct')
  })

  it('drops a ?src= that is not a short word', () => {
    const storage = memory()
    noteArrival({ search: '?src=' + encodeURIComponent('<script>'), storage })
    expect(storage.getItem(ARRIVAL_KEY)).toBeNull()
  })
})

// 入口 (plan 365): the kind of page the arrival opened on.
describe('the page an arrival opened on', () => {
  it('is the one its source led to', () => {
    const storage = memory()
    noteArrival({ referrer: 'https://www.google.com/', page: 'grammar', storage })
    noteArrival({ referrer: 'https://www.tsuji.app/', page: 'app', storage })
    noteArrival({ referrer: 'https://www.reddit.com/', page: 'home', storage })
    expect([arrivalSource({ storage }), arrivalPage({ storage })]).toEqual(['search', 'grammar'])
  })

  it('is kept for a visitor nothing sent, until a source is known', () => {
    const storage = memory()
    noteArrival({ page: 'home', storage })
    noteArrival({ page: 'kana', storage })
    expect([arrivalSource({ storage }), arrivalPage({ storage })]).toEqual(['direct', 'home'])
    noteArrival({ referrer: 'https://www.google.com/', page: 'kanji', storage })
    expect([arrivalSource({ storage }), arrivalPage({ storage })]).toEqual(['search', 'kanji'])
  })

  it('leaves a direct visitor direct when a sign-in sends them back', () => {
    const storage = memory()
    noteArrival({ page: 'home', storage })
    noteArrival({ search: '?code=abc', referrer: 'https://accounts.google.com/', page: 'app', storage })
    expect([arrivalSource({ storage }), arrivalPage({ storage })]).toEqual(['direct', 'home'])
  })

  it('reads the assistant in ChatGPT’s own link, and no other utm_source', () => {
    const chat = memory()
    noteArrival({ search: '?utm_source=chatgpt.com', page: 'grammar', storage: chat })
    expect([arrivalSource({ storage: chat }), arrivalPage({ storage: chat })]).toEqual(['assistant', 'grammar'])
    const letter = memory()
    noteArrival({ search: '?utm_source=newsletter', page: 'home', storage: letter })
    expect(arrivalSource({ storage: letter })).toBe('direct')
    expect(letter.getItem(ARRIVAL_KEY)).not.toContain('newsletter')
  })

  it('answers only a kind the trail accepts, and nothing for an older note', () => {
    expect(arrivalPage({ storage: memory() })).toBeNull()
    expect(arrivalPage({ storage: memory({ [ARRIVAL_KEY]: '{"src":null,"ref":"www.google.com"}' }) })).toBeNull()
    expect(arrivalPage({ storage: memory({ [ARRIVAL_KEY]: '{"src":null,"ref":null,"page":"/en/kanji/5b66"}' }) })).toBeNull()
    expect(VALUES.boarding_done.page).toEqual(PAGES)
    expect(VALUES.boarding_done.source).toEqual(SOURCES)
  })
})

describe('the public pages’ note', () => {
  const run = ({ search = '', referrer = '', seed = {}, page = 'home' } = {}) => {
    const storage = memory(seed)
    new Function('location', 'localStorage', 'document', arrivalScript(page))({ search }, storage, { referrer })
    return storage
  }

  it('writes what the app would have, whatever was noted before', () => {
    const searches = ['', '?src=ig', '?src=TikTok', '?src=', '?src=' + encodeURIComponent('<script>'), '?utm_source=chatgpt.com', '?utm_source=ChatGPT.com&src=yt', '?utm_source=letter', '?code=abc']
    const referrers = ['', 'https://www.google.com/', 'https://gemini.google.com/app', 'https://accounts.google.com/', 'https://www.tsuji.app/en', 'https://l.instagram.com/', 'android-app://com.google.android.googlequicksearchbox/', 'not a url']
    const seeds = [null, '{"src":"tiktok","ref":null}', '{"src":null,"ref":"accounts.google.com"}', '{"src":null,"ref":null,"page":"kana"}', '{"src":null,"ref":"www.reddit.com","page":"home"}', 'not json']
    let count = 0
    for (const search of searches) for (const referrer of referrers) for (const seed of seeds) for (const page of ['grammar', null]) {
      const start = seed ? { [ARRIVAL_KEY]: seed } : {}
      const storage = memory(start)
      noteArrival({ search, referrer, page, storage })
      expect(run({ search, referrer, page, seed: start }).getItem(ARRIVAL_KEY), JSON.stringify({ search, referrer, seed, page })).toBe(storage.getItem(ARRIVAL_KEY))
      count += 1
    }
    expect(count).toBe(864)
  })

  it('leaves a noted arrival alone, and notes nothing for the site itself', () => {
    const seed = { [ARRIVAL_KEY]: JSON.stringify({ src: 'tiktok', ref: null }) }
    expect(arrivalSource({ storage: run({ referrer: 'https://www.google.com/', seed }) })).toBe('tiktok')
    expect(run({ referrer: 'https://www.tsuji.app/en' }).getItem(ARRIVAL_KEY)).toBeNull()
  })

  it('keeps the username of a referral link for the app to suggest, and nothing else (plan 332)', () => {
    const storage = run({ search: '?src=referral&ref=Mei_2' })
    expect(referralSuggestion({ storage })).toBe('Mei_2')
    expect(arrivalSource({ storage })).toBe('referral')
    expect(run({ search: '?src=referral&ref=<b>x</b>' }).getItem(REFERRAL_KEY)).toBeNull()
    expect(run({ search: '?src=tiktok&ref=Mei' }).getItem(REFERRAL_KEY)).toBeNull()
  })
})

describe('noteReferral', () => {
  const memory2 = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

  it('notes the username of the first link only, and only a username', () => {
    const storage = memory2()
    noteReferral({ search: '?src=referral&ref=Aiko', storage })
    noteReferral({ search: '?src=referral&ref=Kenji', storage })
    expect(referralSuggestion({ storage })).toBe('Aiko')
    const other = memory2()
    noteReferral({ search: '?src=referral&ref=a', storage: other })
    noteReferral({ search: '?ref=Aiko', storage: other })
    expect(referralSuggestion({ storage: other })).toBeNull()
  })

  it('reads the referral as an arrival of its own', () => {
    expect(SOURCES).toContain('referral')
    expect(classify({ src: 'referral' })).toBe('referral')
  })
})
