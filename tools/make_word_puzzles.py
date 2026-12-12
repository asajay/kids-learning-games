"""Build games/word-builder/puzzles.json.

Usage: python3 make_word_puzzles.py google-10000-english-usa-no-swears.txt enable1.txt out.json
Word lists: github.com/first20hours/google-10000-english and github.com/dolph/dictionary (ENABLE).
"""
import json, re, sys, random
from collections import Counter

src, enable, out = sys.argv[1], sys.argv[2], sys.argv[3]
real = set(l.strip() for l in open(enable))
block = set("""sex sexy porn nude drug drugs beer wine kill gun guns rape nazi hell damn dead die sexual adult
adults gay viagra casino bet bets poker ass tit tits hoe hoes pee poo fart butt crap""".split())
junk = set("""www com org net html http https pdf faq usa usr ebay inc ltd etc isbn dvd cds mrs asp php xml rss
api url colin kent lang pac til eng mel tel med psi sim mas alt lat cal cos los sol soc ltd ave
fax aol sms cnn pts mac mar matt las sue monte expo libs abs ads ben bio bra cad chi con del dev dis dos gen hon ins ken lab lee lib mag mon nam ons pro pub rec ref reg rep res rom sec ser sri sub ted tom var vat alan beth bras carl casa chad cole comp dale dell docs earl hart hist marc mars mesa meta nuke pope prep pros pubs ruth sans sept soma spec stat temp thru tony troy yang euro grad labs kiss""".split())

ranked = []
for w in open(src):
    w = w.strip().lower()
    if re.fullmatch(r"[a-z]{3,8}", w) and w in real and w not in block and w not in junk and re.search(r"[aeiouy]", w):
        ranked.append(w)
rank = {w: i for i, w in enumerate(ranked)}

def fits(w, c):
    return all(c[k] >= v for k, v in Counter(w).items())

def build(base_len, min_len, top_n, lo, hi, n):
    pool = [w for w in ranked if rank[w] < top_n]
    bases = [w for w in pool if len(w) == base_len and len(set(w)) >= base_len - 1]
    res = []
    for base in bases:
        c = Counter(base)
        sub = sorted({w for w in pool if len(w) >= min_len and fits(w, c)}, key=lambda x: (len(x), x))
        if lo <= len(sub) <= hi:
            res.append({"base": base, "words": sub})
    random.seed(base_len)
    random.shuffle(res)
    return res[:n]

sets = {
    "small": {"min": 3, "puzzles": build(5, 3, 2500, 4, 20, 80)},
    "medium": {"min": 3, "puzzles": build(6, 3, 5000, 6, 30, 100)},
    "large": {"min": 4, "puzzles": build(7, 4, 10000, 8, 35, 120)},
}
json.dump(sets, open(out, "w"), separators=(",", ":"))
for k, v in sets.items():
    print(k, len(v["puzzles"]), [(p["base"], " ".join(p["words"])) for p in v["puzzles"][:3]])
