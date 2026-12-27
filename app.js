/* كلمات متقاطعة — بناء اللغز + الشبكة + التلميحات.
   محرك الترتيب: MichaelWehar/Crossword-Layout-Generator (MIT) — التفاصيل فى NOTICE وlicenses.html */
(function () {
  'use strict';

  var AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
  function toAr(s) { return String(s).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')      // تشكيل وتطويل
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .trim();
  }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ── عشوائية ثابتة (بذرة) عشان نفس اللغز يرجع لنفس المستخدم ── */
  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rnd) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ── تحليل الشبكة: تعارض حروف + تقاطعات + كلمات معزولة ── */
  function analyse(res) {
    var cells = new Map(), occ = new Map(), conflicts = 0;
    res.forEach(function (w) {
      var L = w.answer.split('');
      for (var i = 0; i < L.length; i++) {
        var r = w.orientation === 'across' ? w.starty : w.starty + i;
        var c = w.orientation === 'across' ? w.startx + i : w.startx;
        var k = r + ',' + c;
        if (cells.has(k)) { if (cells.get(k) !== L[i]) conflicts++; }
        else cells.set(k, L[i]);
        if (!occ.has(k)) occ.set(k, []);
        occ.get(k).push(w.answer);
      }
    });
    var cross = {};
    res.forEach(function (w) { cross[w.answer] = 0; });
    occ.forEach(function (v) { if (v.length > 1) v.forEach(function (a) { cross[a]++; }); });
    var isolated = res.filter(function (w) { return cross[w.answer] === 0; }).map(function (w) { return w.answer; });
    return { conflicts: conflicts, cross: cross, isolated: isolated, cells: cells };
  }

  /* ── حارس التلميحات جوّه البناء: تلميح ما يدّيش إجابة أى كلمة فى نفس اللغز ── */
  function bareForm(answer) {
    return (answer.indexOf('ال') === 0 && answer.length > 4) ? answer.slice(2) : answer;
  }
  function clueLeaks(clue, answers) {
    var c = norm(clue);
    for (var i = 0; i < answers.length; i++) {
      var a = norm(answers[i]);
      if (c.indexOf(a) >= 0) return answers[i];
      var b = bareForm(a);
      if (b.length > 2 && c.indexOf(b) >= 0) return answers[i];
    }
    return null;
  }

  /* ── بناء لغز: محاولات + شيل الأقل تقاطعًا (كله داخلى، مفيش رسايل للمستخدم) ── */
  function maxColsForViewport() {
    var board = $('board');
    var avail = (board && board.clientWidth) ? board.clientWidth : Math.min(window.innerWidth, 360) - 48;
    var cols = Math.floor((avail - 2) / 28);        // خلية لا تقل عن ~٢٨px
    return Math.max(8, Math.min(14, cols));
  }

  function buildPuzzle(pool, maxTries) {
    // السقف ثابت (١٤ عمود × ١٦ صف) — لو مفيش ترتيب، ننزّل عدد الكلمات مش نوسّع الشبكة
    var cap = maxColsForViewport();
    var sizes = [];
    [14, 12, 10, 8].forEach(function (n) { var v = Math.min(n, cap); if (sizes.indexOf(v) < 0) sizes.push(v); });
    var attemptsTotal = 0, leakRejects = 0;
    for (var si = 0; si < sizes.length; si++) {
      var size = Math.min(sizes[si], pool.length);
      for (var attempt = 1; attempt <= maxTries; attempt++) {
        attemptsTotal++;
        var order = shuffle(pool, mulberry(attempt * 7919 + size * 31 + si * 101)).slice(0, size);
        var layout = generateLayout(order.map(function (w) { return { clue: w.c, answer: norm(w.w) }; }));
        var a = analyse(layout.result);
        var fits = layout.cols <= cap && layout.rows <= 16;
        if (fits && a.conflicts === 0 && a.isolated.length === 0 && layout.result.length >= size) {
          // تلميح بيسرّب إجابة كلمة تانية فى نفس اللغز = لغز مرفوض، يتولّد تانى
          var answers = layout.result.map(function (w) { return w.answer; });
          var leak = null, leakOwner = '';
          for (var qi = 0; qi < layout.result.length && !leak; qi++) {
            var hit = clueLeaks(layout.result[qi].clue, answers);
            if (hit) { leak = hit; leakOwner = layout.result[qi].answer; }
          }
          if (leak) {
            leakRejects++;
            console.log('[لغز] مرفوض: تلميح «' + leakOwner + '» فيه إجابة «' + leak + '» — إعادة توليد');
            continue;
          }
          console.log('[لغز] نجح: محاولات=' + attemptsTotal + ' شبكة=' + layout.rows + '×' + layout.cols + ' كلمات=' + layout.result.length + ' سقف=' + cap + ' مرفوض-تسريب=' + leakRejects);
          return { ok: true, layout: layout, attempts: attemptsTotal, dropped: [], pool: order, leakRejects: leakRejects };
        }
      }
    }
    console.log('[لغز] فشل بعد ' + attemptsTotal + ' محاولة');
    return { ok: false, attempts: attemptsTotal, dropped: [] };
  }

  /* ── الحالة ── */
  var S = { words: [], cells: new Map(), rows: 0, cols: 0, order: [], current: null };

  function newPuzzle() {
    var pool = shuffle(window.WORDS, Math.random).slice(0, 16);   // بنك ١٦ كلمة، والبناء بينزل بالعدد لو احتاج
    var built = buildPuzzle(pool, 100);
    window.__cwLeakRejects = built.leakRejects || 0;
    if (!built.ok) { $('status').textContent = 'مش قادر أبني لغز دلوقتى — دوس «لغز جديد» تانى.'; return; }
    var res = built.layout.result;
    S.rows = built.layout.rows; S.cols = built.layout.cols;

    // خريطة الخانات + الكلمات
    S.cells = new Map(); S.words = [];
    res.forEach(function (w) {
      var L = w.answer.split('');
      var idx = [];
      for (var i = 0; i < L.length; i++) {
        var r = w.orientation === 'across' ? w.starty : w.starty + i;
        var c = w.orientation === 'across' ? w.startx + i : w.startx;
        var k = r + ',' + c;
        if (!S.cells.has(k)) S.cells.set(k, { r: r, c: c, letter: L[i], num: 0, words: [] });
        var cell = S.cells.get(k);
        idx.push(cell);
        if (cell.words.indexOf(S.words.length) < 0) cell.words.push(S.words.length);
      }
      var src = built.pool.filter(function (p) { return norm(p.w) === w.answer; })[0] || { w: w.answer, c: w.clue, t: '' };
      S.words.push({ answer: w.answer, display: src.w, clue: src.c, topic: src.t, dir: w.orientation, cells: idx, num: 0 });
    });

    // إحداثيات المكتبة بتبدأ من ١ — ننزّلها لصفر عشان الشبكة تترسم كاملة
    var minR = Infinity, minC = Infinity;
    S.cells.forEach(function (cl) { if (cl.r < minR) minR = cl.r; if (cl.c < minC) minC = cl.c; });
    if (minR !== 0 || minC !== 0) {
      var shifted = new Map();
      S.cells.forEach(function (cl) { cl.r -= minR; cl.c -= minC; shifted.set(cl.r + ',' + cl.c, cl); });
      S.cells = shifted;   // الأبعاد ثابتة: الإزاحة بتغيّر نقطة البداية بس
    }

    // ترقيم بترتيب القراءة (صف صف، من اليمين للشمال)
    var n = 0;
    for (var r = 0; r < S.rows; r++) {
      for (var dc = 0; dc < S.cols; dc++) {
        var c = S.cols - 1 - dc;
        var cell = S.cells.get(r + ',' + c);
        if (!cell) continue;
        var starts = S.words.some(function (w) { return w.cells[0] === cell; });
        if (starts) { n++; cell.num = n; S.words.forEach(function (w) { if (w.cells[0] === cell && !w.num) w.num = n; }); }
      }
    }

    render();
    var info = built.layout.result.length;
    $('meta').textContent = 'لغز ' + toAr(info) + ' كلمة · ' + toAr(S.rows) + '×' + toAr(S.cols);
    $('status').textContent = '';
    $('progress').textContent = '٠ / ' + toAr(countCells());
    var first = S.words.slice().sort(function (a, b) { return a.num - b.num; })[0];
    if (first) focusCell(first.cells[0]);
    saveState();
  }

  /* ── حفظ اللغز المفتوح (localStorage) ── */
  var SAVE_KEY = 'crossword-save-v1';
  function saveState() {
    try {
      var cells = [];
      S.cells.forEach(function (cl) { cells.push([cl.r, cl.c, cl.letter, cl.num, (cl.words || []).slice()]); });
      var words = S.words.map(function (w) {
        return { a: w.answer, d: w.display, c: w.clue, t: w.topic, dir: w.dir, n: w.num,
                 cs: w.cells.map(function (cl) { return [cl.r, cl.c]; }) };
      });
      var entries = {};
      S.cells.forEach(function (cl) { if (cl.input && cl.input.value) entries[cl.r + ',' + cl.c] = cl.input.value; });
      localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, rows: S.rows, cols: S.cols, cells: cells, words: words, entries: entries }));
    } catch (e) { /* التخزين مقفول — التطبيق بيكمل عادى */ }
  }

  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
    if (!raw) return false;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return false; }
    if (!d || d.v !== 1 || !d.rows || !d.cols || !d.words || !d.cells || !d.words.length) return false;
    S.rows = d.rows; S.cols = d.cols; S.cells = new Map(); S.words = [];
    d.cells.forEach(function (a) {
      S.cells.set(a[0] + ',' + a[1], { r: a[0], c: a[1], letter: a[2], num: a[3], words: a[4] || [] });
    });
    d.words.forEach(function (w) {
      S.words.push({ answer: w.a, display: w.d, clue: w.c, topic: w.t, dir: w.dir, num: w.n,
        cells: (w.cs || []).map(function (rc) { return S.cells.get(rc[0] + ',' + rc[1]); }) });
    });
    render();
    $('meta').textContent = 'لغز ' + toAr(S.words.length) + ' كلمة · ' + toAr(S.rows) + '×' + toAr(S.cols);
    var entries = d.entries || {}, filled = 0;
    Object.keys(entries).forEach(function (k) {
      var cl = S.cells.get(k);
      if (cl && cl.input) { cl.input.value = entries[k]; filled++; }
    });
    updateProgress();
    $('status').textContent = filled
      ? 'كمّلنا اللغز اللى كنت فيه — ' + toAr(filled) + ' حرف محفوظ. «لغز جديد» بيبدأ لغز تانى.'
      : 'كمّلنا اللغز اللى كنت فيه.';
    var first = S.words.slice().sort(function (a, b) { return a.num - b.num; })[0];
    if (first) focusCell(first.cells[0]);
    return true;
  }

  function countCells() { return S.cells.size; }

  function render() {
    var board = $('board');
    board.innerHTML = '';
    board.style.gridTemplateColumns = 'repeat(' + S.cols + ', var(--cell))';
    for (var r = 0; r < S.rows; r++) {
      for (var dc = 0; dc < S.cols; dc++) {
        var c = S.cols - 1 - dc;                       // قلب للـRTL
        var cell = S.cells.get(r + ',' + c);
        if (!cell) { board.appendChild(el('div', 'cell blank')); continue; }
        var box = el('div', 'cell');
        box.dataset.key = r + ',' + c;
        if (cell.num) box.appendChild(el('span', 'num', toAr(cell.num)));
        var inp = document.createElement('input');
        inp.type = 'text';
        inp.maxLength = 2;
        inp.inputMode = 'text';
        inp.autocomplete = 'off';
        inp.setAttribute('aria-label', 'خانة ' + (cell.num || ''));
        inp.dataset.key = r + ',' + c;
        inp.addEventListener('input', onInput);
        inp.addEventListener('keydown', onKey);
        inp.addEventListener('focus', function () { highlight(r, c); });
        box.appendChild(inp);
        cell.el = box; cell.input = inp;
        board.appendChild(box);
      }
    }
    renderClues();
    fitCells();
  }

  function fitCells() {
    var board = $('board');
    // نعتمد على عرض المحتوى الفعلى للشبكة نفسها (بعد الحشو والحدود) مش على تقدير
    var avail = board.clientWidth || 320;
    var size = Math.floor((avail - 4) / Math.max(1, S.cols));
    size = Math.max(18, Math.min(44, size));
    board.style.setProperty('--cell', size + 'px');
  }

  function renderClues() {
    ['across', 'down'].forEach(function (dir) {
      var list = $(dir);
      list.innerHTML = '';
      S.words.filter(function (w) { return w.dir === dir; })
        .sort(function (a, b) { return a.num - b.num; })
        .forEach(function (w) {
          var li = el('li', 'clue');
          li.dataset.num = w.num;
          li.appendChild(el('span', 'cnum', toAr(w.num)));
          li.appendChild(el('span', 'ctext', w.clue));
          li.addEventListener('click', function () { focusCell(w.cells[0]); });
          w.li = li;
          list.appendChild(li);
        });
    });
  }

  /* ── تفاعل ── */
  function cellAt(r, c) { return S.cells.get(r + ',' + c); }

  function highlight(r, c) {
    var cell = cellAt(r, c);
    Array.prototype.forEach.call(document.querySelectorAll('.cell.active, .cell.inword'), function (e) {
      e.classList.remove('active'); e.classList.remove('inword');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.clue.active'), function (e) { e.classList.remove('active'); });
    if (!cell) return;
    var word = S.words.filter(function (w) { return w.cells.indexOf(cell) > -1; })[0];
    S.current = word || null;
    if (word) {
      word.cells.forEach(function (cl) { if (cl.el) cl.el.classList.add('inword'); });
      if (word.li) { word.li.classList.add('active'); word.li.scrollIntoView({ block: 'nearest' }); }
    }
    if (cell.el) cell.el.classList.add('active');
  }

  function focusCell(cell) {
    if (!cell || !cell.input) return;
    cell.input.focus();
    highlight(cell.r, cell.c);
  }

  function nextInWord(cell, back) {
    var word = S.current;
    if (!word) return null;
    var i = word.cells.indexOf(cell);
    var j = i + (back ? -1 : 1);
    return word.cells[j] || null;
  }

  function onInput(e) {
    var inp = e.target;
    var key = inp.dataset.key.split(',');
    var cell = cellAt(+key[0], +key[1]);
    var v = inp.value.replace(/[^\u0621-\u064A\u0660-\u0669]/g, '');
    inp.value = v.slice(-1);
    if (inp.value) {
      inp.classList.remove('bad');
      var nx = nextInWord(cell, false);
      if (nx && nx.input) nx.input.focus();
    }
    updateProgress();
    saveState();
  }

  function onKey(e) {
    var key = e.target.dataset.key.split(',');
    var r = +key[0], c = +key[1];
    var map = { ArrowRight: [0, -1], ArrowLeft: [0, 1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
    if (e.key === 'Enter') {
      e.preventDefault();
      var sorted = S.words.slice().sort(function (a, b) { return a.num - b.num; });
      var idx = sorted.indexOf(S.current);
      var nxt = sorted[(idx + 1) % sorted.length];
      if (nxt) focusCell(nxt.cells[0]);
      return;
    }
    if (map[e.key]) {
      e.preventDefault();
      var d = map[e.key];
      for (var step = 1; step < Math.max(S.rows, S.cols); step++) {
        var cell = cellAt(r + d[0] * step, c + d[1] * step);
        if (cell) { focusCell(cell); return; }
      }
      return;
    }
    if (e.key === 'Backspace' && !e.target.value) {
      var prev = nextInWord(cellAt(r, c), true);
      if (prev && prev.input) { prev.input.focus(); prev.input.value = ''; updateProgress(); saveState(); }
    }
  }

  function updateProgress() {
    var filled = 0;
    S.cells.forEach(function (cell) { if (cell.input && norm(cell.input.value)) filled++; });
    $('progress').textContent = toAr(filled) + ' / ' + toAr(S.cells.size);
  }

  function check() {
    var wrong = 0, empty = 0;
    S.cells.forEach(function (cell) {
      if (!cell.input) return;
      var v = norm(cell.input.value);
      cell.input.classList.remove('bad');
      if (!v) { empty++; return; }
      if (v !== norm(cell.letter)) { cell.input.classList.add('bad'); wrong++; }
    });
    if (!wrong && !empty) { $('status').textContent = 'صح كله — اللغز اتحل.'; $('status').className = 'status ok'; }
    else if (wrong) { $('status').textContent = toAr(wrong) + ' خانة غلط.'; $('status').className = 'status err'; }
    else { $('status').textContent = toAr(empty) + ' خانة فاضية لسه.'; $('status').className = 'status'; }
  }

  function reveal() {
    S.cells.forEach(function (cell) {
      if (cell.input) { cell.input.value = cell.letter; cell.input.classList.remove('bad'); cell.input.classList.add('given'); }
    });
    updateProgress();
    $('status').textContent = 'ده الحل الكامل. دوس «لغز جديد» تلعب غيره.';
    $('status').className = 'status';
  }

  /* ── بدء ── */
  // لقطة للقراءة فقط — بتستخدمها سكربتات الفحص (مش بتغيّر أى حاجة)
  window.__cwDebug = function () {
    return {
      rows: S.rows, cols: S.cols,
      leakRejects: (window.__cwLeakRejects || 0),
      words: S.words.map(function (w) {
        return { answer: w.answer, display: w.display, dir: w.dir, num: w.num, clue: w.clue,
                 cells: w.cells.map(function (c) { return [c.r, c.c]; }) };
      }),
      grid: (function () {
        var g = [];
        for (var r = 0; r < S.rows; r++) { var row = []; for (var c = 0; c < S.cols; c++) row.push(S.cells.get(r + ',' + c) ? S.cells.get(r + ',' + c).letter : '·'); g.push(row); }
        return g;
      })()
    };
  };

  $('newBtn').addEventListener('click', newPuzzle);
  $('checkBtn').addEventListener('click', check);
  $('revealBtn').addEventListener('click', reveal);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('status').textContent = ''; });
  window.addEventListener('resize', fitCells);

  /* أوفلاين: تسجيل الـservice worker — من غيره «بدون إنترنت» كلام مش حقيقى */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (r) {
        console.log('[أوفلاين] الـservice worker اتسجل: ' + (r.scope || ''));
      }).catch(function (e) { console.log('[أوفلاين] التسجيل فشل: ' + e.message); });
    });
  }

  if (!restore()) newPuzzle();
})();
