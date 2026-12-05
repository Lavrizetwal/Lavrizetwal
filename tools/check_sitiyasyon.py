#!/usr/bin/env python3
"""Vérification INDÉPENDANTE des situations : lit un JSON de lignes [[jour|type, niveau, rép, spec, n],...] et contrôle que la réponse est la seule possible.
Usage : check_sitiyasyon.py fichier.json"""
import sys, json, itertools
rows = json.load(open(sys.argv[1])); bad = 0
def rk(order, c):
    k, a, b = c; pa = order.index(a); n = len(order)
    return [pa < order.index(b), order.index(b) - pa == 1, pa == b, pa != 0, pa != n - 1, abs(pa - order.index(b)) != 1, order.index(b) - pa == 2][k]
for r in rows:
    ans, sp, n = r[2], r[3], r[4]; y = sp.get('y', 0); msg = None
    if y == 0:
        ks = sp['k']; c = sp['p']; S = sp['s']
        idx = {0: 6, 1: 7, 2: None, 3: 10, 4: 11, 5: 12}
        def sig(p): return (p[6], p[7], p[8], p[9], p[10], p[11], p[12])
        def key(p): return [p[6] if k == 0 else p[7] if k == 1 else (p[8], p[9]) if k == 2 else p[10] if k == 3 else p[11] if k == 4 else p[12] for k in ks]
        m = [i for i, p in enumerate(S) if key(p) == key(c)]
        if m != [ans] or len(S) != n: msg = 'lineup %s' % m
    elif y == 1:
        it = sp['i']; cols = list(zip(*it)); odd = None
        diffcols = [j for j in range(5) if len(set(cols[j])) == 2 and min(cols[j].count(v) for v in set(cols[j])) == 1]
        cand = set()
        for j in diffcols:
            for v in set(cols[j]):
                if cols[j].count(v) == 1: cand.add(cols[j].index(v))
        # l'intrus = élément seul de sa valeur sur la règle ET tous les autres identiques sur cet attribut
        rule = [j for j in range(5) if len(set(cols[j])) == 2 and min(cols[j].count(v) for v in set(cols[j])) == 1]
        if len(it) != n: msg = 'odd n'
        else:
            singles = [(j, cols[j].index(v)) for j in range(5) for v in set(cols[j]) if cols[j].count(v) == 1 and len(set(cols[j])) >= 2]
            # un attribut où tous sont égaux sauf un => règle ; aucun autre attribut ne doit isoler un élément
            ruled = [(j, i) for j, i in singles if len(set(cols[j])) == 2]
            others = [(j, i) for j, i in singles if len(set(cols[j])) > 2]
            if len(ruled) != 1 or ruled[0][1] != ans or others: msg = 'odd %s %s' % (ruled, others)
    elif y == 2:
        st, T, m = sp['st'], sp['t'], sp['n']
        sol = [c for c in range(m) if sum(1 for k, t in st if (c == t if k == 0 else c != t)) == T]
        if sol != [ans] or len(st) != m: msg = 'liar %s' % sol
    elif y == 3:
        m, cl, q = sp['n'], sp['cl'], sp['q']
        ok = set(p[q] for p in itertools.permutations(range(m)) if all(rk(p, c) for c in cl))
        if ok != {ans}: msg = 'rank %s' % ok
    elif y == 4:
        a, b = sp['a'], sp['b']; d = [i for i in range(len(a)) if a[i] != b[i]]
        if d != [ans] or len(a) != n: msg = 'diff %s' % d
    if msg: bad += 1; print('MAUVAIS', r[0], r[1], msg)
print('total', len(rows), 'mauvais', bad); sys.exit(1 if bad else 0)
