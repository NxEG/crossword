#!/usr/bin/env python3
"""حارس التلميحات — يمنع إن تلميح أى كلمة يدى إجابة كلمة تانية فى نفس اللغز.
الاستخدام:
  python3 check_clues.py app/words.js          # فحص كل الأزواج (مصفوفة التعارض) — البنك الحقيقى
  python3 check_clues.py app/words.js w1 w2 …  # فحص لغز واحد بالكلمات المختارة
  python3 check_clues.py words.csv             # نفس الحاجة على ملف CSV
بينتهى بـrc=0 لو مفيش تعارض، وrc=1 لو فيه.
"""
import csv, sys, itertools, json

def norm(s):
    s = (s or '').strip()
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ؤ', 'و'), ('ئ', 'ي')):
        s = s.replace(a, b)
    return s

def bare(w):
    w = w.strip()
    return w[2:] if w.startswith('ال') and len(w) > 4 else w

def hits(answer, clue):
    """True لو الإجابة (كاملة أو بدون ال) موجودة جوه التلميح."""
    c = norm(clue)
    return norm(answer) in c or (len(bare(answer)) > 2 and norm(bare(answer)) in c)

def load(path):
    """CSV أو words.js — نفس الشكل: {كلمة: تلميح}."""
    if path.endswith('.js'):
        src = open(path, encoding='utf-8').read()
        data = json.loads(src[src.index('['):src.rindex(']') + 1])
        return {d['w'].strip(): d['c'].strip() for d in data if d.get('w', '').strip()}
    rows = [r for r in csv.DictReader(open(path, encoding='utf-8')) if r.get('الكلمة', '').strip()]
    return {r['الكلمة'].strip(): r['التلميح'].strip() for r in rows}

def check_puzzle(words, clues):
    bad = []
    for w in words:
        if w not in clues:
            bad.append(('كلمة مش موجودة فى الملف', w, ''))
            continue
        if hits(w, clues[w]):
            bad.append(('التلميح فيه إجابته', w, clues[w]))
        for other in words:
            if other != w and hits(other, clues[w]):
                bad.append(('التلميح فيه إجابة تانية', w, '%s ← %s' % (other, clues[w])))
    return bad

def main():
    path = sys.argv[1]
    clues = load(path)
    picked = sys.argv[2:]
    if picked:
        bad = check_puzzle(picked, clues)
        for kind, w, detail in bad:
            print('%s | %s | %s' % (kind, w, detail))
        print('النتيجة: %d مشكلة فى %d كلمة' % (len(bad), len(picked)))
        sys.exit(1 if bad else 0)
    pairs = []
    for a, b in itertools.permutations(clues, 2):
        if hits(b, clues[a]):
            pairs.append((a, b))
    for a, b in pairs:
        print('تعارض: تلميح «%s» فيه إجابة «%s»' % (a, b))
    print('إجمالى التعارضات: %d زوج من %d كلمة' % (len(pairs), len(clues)))
    sys.exit(1 if pairs else 0)   # مصفوفة التعارض كمان لازم تفشّل — مش بس وضع اللغز الواحد

if __name__ == '__main__':
    main()
