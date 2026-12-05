#!/usr/bin/env python3
"""Génère les situations « Sitiyasyon jounen an » (SQL). Usage: gen_sitiyasyon.py START_DATE DAYS > out.sql
Chaque situation : un coupable à identifier parmi N suspects d'après des indices visibles (taille, corpulence,
chaussures, pansement, montre, tatouage). L'unicité de la solution est VÉRIFIÉE à la génération."""
import sys, json, random, datetime

COL = ['red','white','black','green','yellow','blue','orange']
TYPES = ['sneaker','boot','sandal']
SKIN = ['#F1C7A0','#D9A06F','#B87848','#8A5530','#5E3A20']
HAIRS = ['short','long','bald','curly','bun']
HAIRC = ['#1b1b1b','#5a3a1e','#d9b45a','#8d8d8d']
TOPC = ['#3b6fb6','#c0392b','#2e8b57','#e0b100','#7d3c98','#f0f0f0','#e67e22','#16a085']
PANTS = ['#2c4a78','#3a3a3a','#8a7a55','#5b3f2a']
THEMES = ['bijou','phone','market','pharma']
# niveau -> (nb suspects, attributs indices, d_min, d_max : nb d'attributs différents par leurre)
LV = {1:(3,['h','shoes'],2,2), 2:(4,['h','shoes','band'],2,3), 3:(5,['h','shoes','band'],1,2),
      4:(6,['h','build','shoes','band','watch'],1,2), 5:(7,['h','build','shoes','band','watch','tat'],1,1),
      6:(8,['h','build','shoes','band','watch','tat'],1,1), 7:(9,['h','build','shoes','band','watch','tat'],1,1)}
# niveaux 6-7 (défi du jour : niveau affiché + 2) : écarts de taille de 5 cm seulement

def other(rng, dom, v):
    return rng.choice([x for x in dom if x != v])

def rand_side(rng, allow_none=True):
    return rng.choice(['L','R',None] if allow_none else ['L','R'])

def fix_arms(p, rng):
    if p['band'] and p['watch'] and p['band'] == p['watch']:
        p['watch'] = 'L' if p['band'] == 'R' else 'R'

def cosmetic(rng):
    return dict(skin=rng.choice(SKIN), hair=rng.choice(HAIRS), hairc=rng.choice(HAIRC), topc=rng.choice(TOPC),
                pants=rng.choice(PANTS), glasses=rng.random() < .25)

def attr_val(rng, k):
    if k == 'h': return rng.choice(range(150, 195, 5))
    if k == 'build': return rng.choice(['S','M','H'])
    if k == 'shoes': return [rng.choice(COL), 'sneaker']
    return rng.choice(['L','R'])

def differ(rng, k, v, lv, others_h):
    if k == 'h':
        c = [x for x in range(150, 195, 5) if abs(x - v) >= (5 if lv >= 6 else 10)]
        return rng.choice(c)
    if k == 'build': return other(rng, ['S','M','H'], v)
    if k == 'shoes':
        if lv >= 4 and rng.random() < .5: return [v[0], other(rng, TYPES, v[1])]
        return [other(rng, COL, v[0]), rng.choice(TYPES) if lv >= 4 else v[1]]
    return other(rng, ['L','R',None], v)   # bandage / montre / tatouage : autre côté ou absent

def make(lv, seed):
    rng = random.Random(seed)
    n, attrs, dmin, dmax = LV[lv]
    for _try in range(500):
        c = dict(cosmetic(rng))
        for k in ['h','build','shoes','band','watch','tat']:
            c[k] = attr_val(rng, k) if k in attrs else (None if k in ('band','watch','tat') else ('M' if k=='build' else [rng.choice(COL),'sneaker']))
        fix_arms(c, rng)
        decoys, ok = [], True
        # chaque attribut doit être la SEULE différence d'au moins un leurre (niveaux 3-5) pour être nécessaire
        sole = list(attrs); rng.shuffle(sole)
        for i in range(n - 1):
            p = dict(cosmetic(rng))
            for k in ['h','build','shoes','band','watch','tat']: p[k] = c[k]
            if lv >= 3 and i < len(sole) and (dmax == 1 or i < len(sole)):
                diff = [sole[i]]
            else:
                diff = rng.sample(attrs, rng.randint(dmin, min(dmax, len(attrs))))
            for k in diff:
                p[k] = differ(rng, k, c[k], lv, None)
            # attributs hors indices : aléatoires
            for k in ['h','build','shoes','band','watch','tat']:
                if k not in attrs:
                    p[k] = rng.choice(range(150,195,5)) if k=='h' else (rng.choice(['S','M','H']) if k=='build' else ([rng.choice(COL), rng.choice(TYPES)] if k=='shoes' else (rng.choice(['L','R']) if rng.random() < .2 else None)))
            fix_arms(p, rng)
            decoys.append(p)
        people = decoys + [c]
        # vérification : un seul suspect correspond sur tous les attributs d'indice
        match = [i for i, p in enumerate(people) if all(p[k] == c[k] for k in attrs)]
        if match != [len(people) - 1]: continue
        # les leurres doivent différer entre eux (pas de doublons exacts sur les indices) — sinon ambigu visuellement
        sig = [json.dumps([p[k] for k in attrs]) for p in people]
        if len(set(sig)) < len(sig) - (0 if lv >= 4 else 2): continue
        # chaque indice utile : au moins un leurre ne diffère que par lui (niveaux >=3)
        if lv >= 3:
            need = True
            for k in attrs:
                if not any(all((p[j] == c[j]) for j in attrs if j != k) and p[k] != c[k] for p in decoys): need = False
            if not need: continue
        order = list(range(n)); rng.shuffle(order)
        shuffled = [people[i] for i in order]
        ans = order.index(n - 1)
        return dict(type='lineup', theme=rng.choice(THEMES), lv=lv, clues=attrs, culprit=c, suspects=shuffled), ans
    raise SystemExit('génération impossible niveau %d seed %s' % (lv, seed))

def schedule(days, start_blocks=[3,1,4,2,5]):
    rng = random.Random(20261204)
    seq = list(start_blocks)
    while len(seq) < days:
        b = [1,2,3,4,5]; rng.shuffle(b)
        if b[0] == seq[-1]: b[0], b[1] = b[1], b[0]
        seq += b
    return seq[:days]


# ───────────────────────── Autres types de situations ─────────────────────────
import itertools

def make_odd(lv, rng):
    """Intrus : un élément diffère des autres sur UN attribut (règle) ; les attributs libres varient sans jamais isoler un élément."""
    n = lv + 3
    dom = {'shape':6, 'color':6, 'fill':2, 'rot':4, 'marks':3}
    if lv >= 6:
        rule = rng.choice(['fill', 'rot', 'marks']); free = [k for k in dom if k != rule]
    else:
        rule = {1:'color', 2:'shape', 3:'fill', 4:'rot', 5:'marks'}[lv]
        free = {1:[], 2:['color'], 3:['color','shape'], 4:['color','shape','fill'], 5:['color','shape','fill','rot']}[lv]
    def spread(k):
        g = rng.randint(1, max(1, min(3, n // 2, dom[k])))
        vals = rng.sample(range(dom[k]), g)
        out = [v for v in vals for _ in range(2)]
        while len(out) < n: out.append(rng.choice(vals))
        rng.shuffle(out); return out
    for _ in range(2000):
        base = {k: rng.randrange(dom[k]) for k in dom}
        items = [dict(base) for _ in range(n)]
        for k in free:
            col = spread(k)
            for it, v in zip(items, col): it[k] = v
        odd = rng.randrange(n)
        items[odd][rule] = (base[rule] + 1 + rng.randrange(dom[rule] - 1)) % dom[rule]
        # l'intrus ne doit pas être isolé par un attribut libre (valeur apparaissant 1 fois)
        if any([it[k] for it in items].count(items[odd][k]) == 1 for k in free): continue
        return dict(y=1, n=n, i=[[it['shape'], it['color'], it['fill'], it['rot'], it['marks']] for it in items]), odd
    raise SystemExit('odd impossible')

LIAR_P = {1:(3,2), 2:(4,3), 3:(5,1), 4:(6,2), 5:(7,3), 6:(8,3), 7:(8,4)}
def make_liar(lv, rng):
    n, T = LIAR_P[lv]
    for _ in range(200000):
        st = []
        for sp in range(n):
            t = rng.randrange(n)
            if rng.random() < .5:
                if t == sp: t = (t + 1 + rng.randrange(n - 1)) % n
                st.append([0, t])
            else: st.append([1, t])
        sol = []
        for c in range(n):
            tr = sum(1 for k, t in st if (c == t if k == 0 else c != t))
            if tr == T: sol.append(c)
        if len(sol) == 1:
            nm = list(range(len(NAMES))); rng.shuffle(nm)
            return dict(y=2, n=n, th=rng.randrange(6), nm=nm[:n], st=st, t=T), sol[0]
    raise SystemExit('liar impossible lv%d' % lv)

NAMES = ['Jan','Mari','Pòl','Rozmina','Lukas','Fedlin','Wilner','Ketlin']
RK = {1:(3,[0,2]), 2:(4,[0,1,2]), 3:(5,[0,1,3,4]), 4:(6,[0,1,3,4,5]), 5:(6,[0,1,5,6,3,4]), 6:(7,[0,1,3,4,5,6]), 7:(7,[0,5,6,3,4,1])}
def rk_true(order, c):
    k, a, b = c; pa = order.index(a); n = len(order)
    if k == 0: return pa < order.index(b)
    if k == 1: return order.index(b) - pa == 1
    if k == 2: return pa == b
    if k == 3: return pa != 0
    if k == 4: return pa != n - 1
    if k == 5: return abs(pa - order.index(b)) != 1
    if k == 6: return order.index(b) - pa == 2
def make_rank(lv, rng):
    n, kinds = RK[lv]
    perms = list(itertools.permutations(range(n)))
    for _ in range(300):
        order = list(range(n)); rng.shuffle(order)
        q = rng.randrange(n)
        clues = []; cand = perms
        def single(c): return len(set(p[q] for p in c)) == 1
        tries = 0
        while not single(cand) and tries < 600:
            tries += 1
            k = rng.choice(kinds); a = rng.randrange(n); b = rng.randrange(n)
            if k == 2: b = order.index(a)
            elif k in (3, 4): b = 0
            elif a == b: continue
            c = [k, a, b]
            if rk_true(order, c) and c not in clues:
                nc = [p for p in cand if rk_true(p, c)]
                if len(nc) < len(cand): clues.append(c); cand = nc
        if not single(cand): continue
        def ans_of(cl): return set(p[q] for p in perms if all(rk_true(p, c) for c in cl))
        i = 0
        while i < len(clues):             # retirer les indices inutiles
            rest = clues[:i] + clues[i+1:]
            if len(ans_of(rest)) == 1: clues = rest
            else: i += 1
        if len(clues) < (n - 1 if lv < 3 else n - 2): continue
        nm = list(range(len(NAMES))); rng.shuffle(nm); nm = nm[:n]
        ans = list(ans_of(clues))[0]
        return dict(y=3, n=n, th=rng.randrange(4), nm=nm, cl=clues, q=q), ans
    raise SystemExit('rank impossible lv%d' % lv)

CLOSE = {0:1, 1:0, 2:3, 3:2, 4:5, 5:4, 6:7, 7:6}     # couleurs voisines (rouge/orange, bleu/turquoise ...)
def make_diff(lv, rng):
    n = lv + 3
    shapes = 3 if lv >= 7 else 6
    a = [[rng.randrange(shapes), rng.randrange(8), 1] for _ in range(n)]
    b = [list(x) for x in a]
    i = rng.randrange(n)
    kind = lv if lv <= 5 else rng.choice([4, 5])
    if kind == 1: b[i] = None
    elif kind == 2:
        b[i][1] = rng.choice([c for c in range(8) if c != a[i][1] and c != CLOSE[a[i][1]]])
    elif kind == 3: b[i][0] = (a[i][0] + 1 + rng.randrange(5)) % 6
    elif kind == 4: b[i][1] = CLOSE[a[i][1]]
    else: b[i][2] = 0
    return dict(y=4, n=n, a=a, b=b), i

def make_any(ty, lv, seed):
    rng = random.Random(seed)
    if ty == 0: spec, ans = make(lv, seed); return compact(spec), ans, len(spec['suspects'])
    if ty == 1: sp, ans = make_odd(lv, rng)
    elif ty == 2: sp, ans = make_liar(lv, rng)
    elif ty == 3: sp, ans = make_rank(lv, rng)
    else: sp, ans = make_diff(lv, rng)
    return sp, ans, sp['n']

def type_schedule(days, first=None):
    rng = random.Random(77123)
    seq = list(first or [])
    while len(seq) < days:
        b = [0, 1, 2, 3, 4]; rng.shuffle(b)
        if seq and b[0] == seq[-1]: b[0], b[1] = b[1], b[0]
        seq += b
    return seq[:days]

SIDE = {None: 0, 'L': 1, 'R': 2}
def enc(p):
    return [SKIN.index(p['skin']), HAIRS.index(p['hair']), HAIRC.index(p['hairc']), TOPC.index(p['topc']), PANTS.index(p['pants']),
            1 if p['glasses'] else 0, p['h'], ['S','M','H'].index(p['build']), COL.index(p['shoes'][0]), TYPES.index(p['shoes'][1]),
            SIDE[p['band']], SIDE[p['watch']], SIDE[p['tat']]]

def compact(spec):
    return {'t': THEMES.index(spec['theme']), 'k': [['h','build','shoes','band','watch','tat'].index(k) for k in spec['clues']],
            'p': enc(spec['culprit']), 's': [enc(x) for x in spec['suspects']]}

def bank(per):
    """Banque de jeu libre pour Edu : [[type, niveau 1-7, réponse, spec, nb choix], ...] (graines 'free-…', jamais utilisées par le défi du jour)."""
    out = []
    for ty in range(5):
        for lv in range(1, 8):
            for i in range(per):
                sp, ans, n = make_any(ty, lv, 'free-%d-%d-%d' % (ty, lv, i))
                out.append([ty, lv, ans, sp, n])
    return out

if __name__ == '__main__':
    # usage: gen_sitiyasyon.py START DAYS [OFFSET] [--hard]  → JSON [[jour,niveau,rép,spec,n],...] pour zs_load
    #        gen_sitiyasyon.py --bank PER                     → banque de jeu libre d'Edu
    if sys.argv[1] == '--bank':
        print(json.dumps(bank(int(sys.argv[2])), ensure_ascii=False, separators=(',', ':'))); raise SystemExit
    hard = '--hard' in sys.argv; argv = [a for a in sys.argv if a != '--hard']
    start = datetime.date.fromisoformat(argv[1]); days = int(argv[2])
    off = int(argv[3]) if len(argv) > 3 else 0     # décalage dans le planning (jour de départ du planning = 2026-12-04)
    lvs = schedule(days + off); tys = type_schedule(days + off, first=[0])
    rows = []
    for i in range(days):
        d = start + datetime.timedelta(days=i)
        lv = lvs[off + i]
        sp, ans, n = make_any(tys[off + i], lv + (2 if hard else 0), 'sit-%s%s' % (d.isoformat(), '-d' if hard else ''))
        rows.append([d.isoformat(), lv, ans, sp, n])
    print(json.dumps(rows, ensure_ascii=False, separators=(',', ':')))
