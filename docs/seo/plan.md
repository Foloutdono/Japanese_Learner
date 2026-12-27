# The search plan (plan 365)

How Tsuji is found from a search engine: where it stands, what is built,
what opens next and on which figure, and what only the owner can do.
`keywords.md` holds the landing page's terms; this file holds the rest.

## Where it stood, 27 December 2026

| | |
|---|---|
| Pages a search engine could show | 3: `/`, `/en`, `/es` |
| `site:tsuji.app` | no page of the site found by our search tool; Search Console is the figure to trust |
| An address that does not exist | answered with the app at HTTP 200 (a soft 404), so was every app route |
| Boardings in 30 days | 147, of which 4 to 10 from a search engine (3 to 7 %) |
| Since the source has been noted | 6 to 24 from search, against 163 from the stores (187 came before it was noted) |
| Interface language chosen by hand | English 127, French 113, Indonesian 1, Spanish 1 |

Why a range: until this plan, coming back from a Google sign-in read as
coming from Google's search. Of the 24, 13 kept their card with Google and
5 had an account already, and no learner counted as direct had kept theirs
with Google. The low figure leaves out all 18.

Two things follow. One page a language cannot rank for thousands of
different questions, and the "French first" of `keywords.md` is not what
the learners are: as many chose English.

## The idea

People who learn Japanese search for one thing at a time: what does
〜てはいけません mean, how is 駅 written, the list of N4 kanji. The app
already holds the answers, written for it and checked. So each answer
has a public page, whole without an account, in the four languages the
content is written in, and ends on the way into the app.

This is the **reference** (`frontend/reference/`, its README): 4,044
pages written by the web build from the catalogue, the decks and KanjiVG.

| Pages | Per language | What nobody else has there |
|---|---|---|
| A grammar point | 752 | a lesson written for Tsuji: structure, rule, uses, trap, four sentences with furigana, what it is confused with |
| A kanji, N5 and N4 | 236 | stroke order step by step, the course's words with it, sentences linked to their grammar |
| A list: kanji, words, grammar, by level | 15 | the whole list on one page, the most used first |
| A level, N5 to N1 | 5 | the exam's papers, times and pass marks |
| Hiragana, katakana | 2 | every sound a tap away, stroke order |
| The index | 1 | |

### Why this is not page spam

Google's rule on *scaled content abuse* is about pages made in bulk to
rank and of little use to the person who opens one. The line held here:

- A page exists only where there is something of ours to read on it. A
  kanji with too few words and sentences in the course has none
  (`KANJI_MIN_USES`), and no word has a page: a word, its reading and its
  meaning are a dictionary's entry, which Jisho has.
- Nothing is behind the sign-up. The button is at the top and the end.
- A language joins when the content is whole in it, never by machine at
  build time.
- The JLPT publishes no official list since 2010, and every list says so.
- The content audit reads the same sentences the pages print.

## Which page answers which search

| Search | en | fr | es | id |
|---|---|---|---|---|
| a level's kanji | jlpt n5 kanji list | kanji jlpt n5 liste | lista de kanji n5 | daftar kanji n5 |
| a level's words | jlpt n5 vocabulary | vocabulaire jlpt n5 | vocabulario jlpt n5 | kosakata jlpt n5 |
| a level's grammar | jlpt n5 grammar list | grammaire jlpt n5 | gramática jlpt n5 | tata bahasa n5 |
| a grammar point | te wa ikemasen meaning | te wa ikemasen grammaire | te wa ikemasen gramática | arti te wa ikemasen |
| a kanji | 駅 stroke order | kanji gare | kanji estación | kanji stasiun |
| the kana | hiragana chart | tableau hiragana | tabla hiragana | tabel hiragana |
| the product | learn Japanese app | application japonais | app para aprender japonés | (no landing page yet) |

These are read off result pages, not counted: no volume tool was
reachable. The heads (hiragana chart, kanji list) are held by old, strong
sites and will take the longest. The grammar points are the best chance:
the searches are specific, there are many of them, and we expect fewer
pages to answer them in French, Spanish and Indonesian.

## What was fixed under the pages

- An address with no page under a language is a real 404, in the four
  languages. The app's own document is `noindex`: its screens are not
  results.
- `sitemap.xml` is an index: the landing pages, then one map a language
  and a kind, so Search Console says which group is indexed.
- Every page names itself (`canonical`) and its three translations
  (`hreflang`). A reader of any other language gets **English**, which
  was French.
- The landing page's footer leads to the levels and the kana, so the one
  page others link to passes that on.
- Breadcrumbs and `LearningResource` markup. No FAQ markup: Google
  stopped showing it for sites like this one.

## The waves

A wave opens on a figure, never on a date. The figures are Search
Console's page-indexing report, read per sitemap.

| Wave | What | Opens when |
|---|---|---|
| 1 | What is described above | now |
| 2 | Kanji pages for N3, then N2 and N1 (`KANJI_PAGE_LEVELS`) | six weeks after wave 1, at least 60 % of the N5 and N4 kanji pages are indexed in English |
| 3 | A landing page in Indonesian, `/id` | the Indonesian maps bring clicks at all: a home nobody arrives at can wait |
| 4 | Pages that compare two points (は and が, から and ので) | the grammar pages have clicks, and the queries report names the pairs people search |

**When to cut.** If, ten weeks in, a map has less than 30 % of its pages
indexed, or most of it is "Crawled, currently not indexed", Google finds
that group thin. Take the group out (its kind from its map, `noindex` on
its pages) before adding any other: pages it dislikes weigh on the ones
it likes.

## Reading the result

Once a month, in this order:

1. **Indexed?** Search Console, Pages, per sitemap.
2. **Seen and clicked?** Performance, by page group (filter on
   `/grammar/`, `/grammaire/`, `/kanji/`, `/jlpt/`) and by query. A page
   with many impressions at positions 5 to 15 is the one to improve; a
   high position with few clicks needs a better title.
3. **Boarded, and through which pages?** "Where they came from" in the
   weekly digest, or "Embarqués par source" and "Embarqués par page
   d'arrivée" in Metabase's funnels: `boarding_done`'s `source` (`search`,
   and `assistant` for ChatGPT, Gemini, Claude, Perplexity and the like)
   beside its `page` (home, list, grammar, kanji, kana, app). The baseline is
   4 to 10 from search in 30 days. `page` is known from the day this ships.

| By | Indexed | Boardings from search in 30 days |
|---|---|---|
| mid-February 2027 | half of wave 1 | 20 |
| end of March 2027 | 70 % | 40 |
| end of June 2027 | 80 % | 120 |

These are aims, not forecasts: a young domain is trusted slowly, and
search will not by itself reach the 1,040 active learners the business
plan wants by the end of March. It is the channel that keeps paying after
the posts stop.

## What only the owner can do

1. **Search Console**: add `tsuji.app` as a *domain* property and verify
   it with the DNS record it gives. Then Sitemaps, and submit
   `https://tsuji.app/sitemap.xml`. Nothing else here can be measured
   before that.
2. **Bing Webmaster Tools**: import the property from Search Console. Bing
   also feeds DuckDuckGo.
3. **Ask for ten pages by hand** (URL inspection, Request indexing): the
   three landing pages, `/en/jlpt`, `/fr/jlpt`, `/en/jlpt/n5`,
   `/fr/jlpt/n5`, `/en/hiragana`, `/en/jlpt/n5/kanji`, `/fr/jlpt/n5/kanji`.
4. **Links.** The domain has few, and nothing on our pages replaces them.
   In order of return: the French and English "best apps to learn
   Japanese" round-ups named in `keywords.md` (write to each author, offer
   a pass); the resource lists of r/LearnJapanese and of university
   Japanese departments, with the list or chart that fits; the link in
   every video's description, to the page of what the video teaches
   rather than to the home page.
5. **Keyword Planner**, for the tiers above, with any Google Ads account.

## Left out on purpose

- **A page per word**: see "Why this is not page spam".
- **A blog.** It needs a writer every week, and the reference answers the
  same searches with what is already written.
- **Quizzes and mock exams in public.** They are the product.
