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
      4:(6,['h','build','shoes','band','watch'],1,2), 5:(7,['h','build','shoes','band','watch','tat'],1,1)}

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
        c = [x for x in range(150, 195, 5) if abs(x - v) >= 10]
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

SIDE = {None: 0, 'L': 1, 'R': 2}
def enc(p):
    return [SKIN.index(p['skin']), HAIRS.index(p['hair']), HAIRC.index(p['hairc']), TOPC.index(p['topc']), PANTS.index(p['pants']),
            1 if p['glasses'] else 0, p['h'], ['S','M','H'].index(p['build']), COL.index(p['shoes'][0]), TYPES.index(p['shoes'][1]),
            SIDE[p['band']], SIDE[p['watch']], SIDE[p['tat']]]

def compact(spec):
    return {'t': THEMES.index(spec['theme']), 'k': [['h','build','shoes','band','watch','tat'].index(k) for k in spec['clues']],
            'p': enc(spec['culprit']), 's': [enc(x) for x in spec['suspects']]}

if __name__ == '__main__':
    start = datetime.date.fromisoformat(sys.argv[1]); days = int(sys.argv[2])
    seq = schedule(days)
    out = []
    for i in range(days):
        d = start + datetime.timedelta(days=i)
        spec, ans = make(seq[i], 'sit-%s' % d.isoformat())
        out.append("insert into public.zs_sit(day,lv,spec) values ('%s',%d,'%s'::jsonb) on conflict (day) do nothing;" % (d, seq[i], json.dumps(compact(spec), ensure_ascii=False, separators=(',',':')).replace("'", "''")))
        out.append("insert into public.zs_key(day,ans) values ('%s',%d) on conflict (day) do nothing;" % (d, ans))
    print('\n'.join(out))
