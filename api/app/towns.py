"""Towns and US national parks to choose from, looked up without the internet.

towns.tsv.gz is made from GeoNames (geonames.org), licensed CC BY 4.0: parks first, then towns by size.
"""
import gzip
import re
import unicodedata
from functools import cache
from pathlib import Path


def _plain(text: str) -> str:
    """Lower case without accents or punctuation, so "st louis" finds "St. Louis"."""
    text = unicodedata.normalize("NFKD", text.replace("-", " "))
    return " ".join(re.sub(r"[^\w\s]", "", "".join(c for c in text if not unicodedata.combining(c))).casefold().split())


@cache
def _towns() -> list[tuple]:
    towns = []
    with gzip.open(Path(__file__).with_name("towns.tsv.gz"), "rt", encoding="utf-8") as file:
        for line in file:
            name, other, region, code, country, lat, lon = line.rstrip("\n").split("\t")
            # "Zion" alone means the park first, then the town in Illinois.
            names = {_plain(name), _plain(other), _plain(name.partition(" National Park")[0])} - {""}
            towns.append((names, name, region, code, country, float(lat), float(lon)))
    return towns


def _find(name: str, region: str) -> list[dict]:
    found: list[list[tuple]] = [[], [], []]
    for town in _towns():
        names = town[0]
        if name in names:
            rank = 0
        elif any(n.startswith(name) for n in names):
            rank = 1
        elif any(f" {name}" in n for n in names):
            rank = 2
        else:
            continue
        if region and region != town[3].casefold() and not _plain(town[2]).startswith(region):
            continue
        found[rank].append(town)
    return [
        {"name": t[1], "region": t[2], "country": t[4], "lat": t[5], "lon": t[6]}
        for t in (found[0] + found[1] + found[2])[:10]
    ]


def search(text: str) -> list[dict]:
    """Up to 10 matches, larger towns first. Understands "Springfield, MO" and "springfield missouri"."""
    name, _, region = (_plain(part) for part in text.partition(","))
    if len(name) < 2:
        return []
    found = _find(name, region)
    words = name.split()
    for split in range(len(words) - 1, 0, -1):
        if found or region:
            break
        found = _find(" ".join(words[:split]), " ".join(words[split:]))
    return found
