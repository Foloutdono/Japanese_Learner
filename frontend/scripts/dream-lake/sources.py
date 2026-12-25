"""夢の湖 — what the place is made of that nobody here made (plan 360).

    python3 sources.py FOLDER       then DREAM_SOURCES=FOLDER for build.mjs

Fetched once, about 900 MB, and never committed: photographed skies and
concrete (ambientCG, CC0), people and their clothes (MakeHuman's own packs,
CC0), and the ground itself (SRTM, NASA and the USGS, in the public domain).
THIRD_PARTY_NOTICES.md says it too. What is there already is left alone.
"""
import os
import sys
import urllib.request
import zipfile

AMBIENT = 'https://ambientcg.com/get?file='
PEOPLE = 'https://files.makehumancommunity.org/asset_packs'
WHAT = {
    'sky': [f'{AMBIENT}DaySkyHDRI{n}A_4K.zip' for n in ('029', '030', '040')],
    'tex/c34': [f'{AMBIENT}Concrete034_2K-JPG.zip'],
    # One hour of arc of Honshu, Fuji in it.
    'dem': ['https://s3.amazonaws.com/elevation-tiles-prod/skadi/N35/N35E138.hgt.gz'],
    # The base mesh, its targets and its rig are the Blender add-on's own.
    'people/mpfb': ['https://extensions.blender.org/download/sha256:c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad/add-on-mpfb-v2.0.18.zip'],
    'people/system': [f'{PEOPLE}/makehuman_system_assets/makehuman_system_assets_cc0.zip'],
    **{f'people/{p}': [f'{PEOPLE}/{p}/{p}_cc0.zip'] for p in ('hair01', 'suits01', 'shirts01', 'pants01', 'dress01', 'poses01')},
}


def fetch(url, to):
    os.makedirs(to, exist_ok=True)
    name = os.path.join(to, url.split('file=')[-1].split('/')[-1])
    if os.path.exists(name):
        return
    print(url, flush=True)
    ask = urllib.request.Request(url, headers={'User-Agent': 'dream-lake-build'})
    with urllib.request.urlopen(ask) as r, open(name + '.part', 'wb') as f:
        while block := r.read(1 << 20):
            f.write(block)
    if name.endswith('.zip'):
        # `extractall` keeps what is in it inside the folder.
        with zipfile.ZipFile(name + '.part') as z:
            z.extractall(to)
    os.replace(name + '.part', name)


if __name__ == '__main__':
    for folder, urls in WHAT.items():
        for url in urls:
            fetch(url, os.path.join(sys.argv[1], folder))
