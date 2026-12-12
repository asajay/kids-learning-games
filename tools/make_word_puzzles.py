import json, re, sys, random
from collections import Counter
src, out, enable = sys.argv[1], sys.argv[2], sys.argv[3]
real = set(l.strip() for l in open(enable))
block = set("""sex sexy porn nude drug drugs beer wine kill gun guns rape nazi hell damn dead die sexual adult adults gay viagra casino bet bets poker""".split())
junk = set("""www com org net html http https pdf faq usa uk usr ebay inc ltd pmid etc isbn dvd cds mrs asp php xml rss api url colin kent lang""".split())
words = []
for w in open(src):
    w = w.strip().lower()
    if not re.fullmatch(r"[a-z]{4,8}", w): continue
    if w in block or w in junk or w not in real: continue
    if not re.search(r"[aeiouy]", w): continue
    words.append(w)
words = sorted(set(words))
def fits(w, c):
    wc = Counter(w)
    return all(c[k] >= v for k, v in wc.items())
puzzles = []
for base in [w for w in words if len(w) == 7 and len(set(w)) >= 6]:
    c = Counter(base)
    sub = sorted([w for w in words if fits(w, c)], key=lambda x: (len(x), x))
    if 8 <= len(sub) <= 35:
        puzzles.append({"base": base, "words": sub})
random.seed(7); random.shuffle(puzzles)
json.dump({"puzzles": puzzles[:120]}, open(out, "w"), separators=(",", ":"))
print(len(words), len(puzzles), puzzles[0])
