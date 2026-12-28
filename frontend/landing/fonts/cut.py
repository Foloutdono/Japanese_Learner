"""The landing page's rounded Japanese, cut to the glyphs it prints.

Dream lake sets its Japanese in M PLUS Rounded 1c, as the app does; a phone
has no face like it, and the app's slices (some 120 files) are far too many
for a first page. So the page carries one small file: every Japanese glyph of
its three languages, in the one weight the app uses (src/skin/faces.js), out
of the @fontsource package's own slices.

    pip install fonttools brotli        # in a virtual environment of its own
    npm run landing && python3 landing/fonts/cut.py && npm run landing

Writes public/landing/fonts/m-plus-rounded-1c-page-700-normal.woff2 and
landing/fonts/glyphs.mjs, which page.mjs turns into the face's unicode-range.
src/landing.test.js fails on a glyph the page prints and the cut lacks.
"""
import json
import re
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

FRONT = Path(__file__).resolve().parents[2]
PACK = FRONT / 'node_modules/@fontsource/m-plus-rounded-1c'
OUT = FRONT / 'public/landing/fonts/m-plus-rounded-1c-page-700-normal.woff2'
PAGES = [FRONT / 'public/landing' / p for p in ('index.html', 'en/index.html', 'es/index.html')]
JAPANESE = re.compile(r'[\u2e80-\u9fff\uff00-\uffef]')


def spans(text):
    """A unicode-range string as a set of code points."""
    found = set()
    for part in text.split(','):
        lo, _, hi = part.strip().removeprefix('U+').partition('-')
        found.update(range(int(lo, 16), int(hi or lo, 16) + 1))
    return found


def main():
    wanted = set()
    for page in PAGES:
        html = re.sub(r'<style>.*?</style>', '', page.read_text('utf-8'), flags=re.S)
        wanted.update(map(ord, JAPANESE.findall(html)))
    ranges = json.loads((PACK / 'unicode.json').read_text())
    left, parts = set(wanted), []
    with tempfile.TemporaryDirectory() as tmp:
        for key, text in ranges.items():
            here = left & spans(text)
            if not here or key.startswith('latin'):
                continue
            font = TTFont(PACK / f"files/m-plus-rounded-1c-{key.strip('[]')}-700-normal.woff2")
            here &= set(font.getBestCmap())
            if not here:
                continue
            options = subset.Options(layout_features=[], hinting=False, notdef_outline=True)
            cutter = subset.Subsetter(options)
            cutter.populate(unicodes=here)
            cutter.subset(font)
            font.flavor = None
            path = Path(tmp) / f'{len(parts)}.ttf'
            font.save(path)
            parts.append(str(path))
            left -= here
        merged = Merger().merge(parts)
        merged.flavor = 'woff2'
        merged.save(OUT)
    glyphs = ''.join(chr(c) for c in sorted(wanted - left))
    (Path(__file__).parent / 'glyphs.mjs').write_text(
        '// Written by cut.py: every Japanese glyph in the page\'s own cut of the\n'
        f"// rounded face. Never by hand.\nexport const PAGE_GLYPHS = '{glyphs}'\n", 'utf-8')
    print(f'{len(glyphs)} glyphs, {OUT.stat().st_size / 1000:.1f} KB', 'missing: ' + ''.join(map(chr, left)) if left else '')


if __name__ == '__main__':
    main()
