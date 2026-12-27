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

  /* ── بناء لغز: محاولات + شيل الأقل تقاطعًا (كله داخلى، مفيش رسايل للمستخدم) ── */
  function buildPuzzle(pool, target, maxTries) {
    var working = pool.slice(), attempts = 0, lastCross = null, dropped = [];
    while (working.length >= 8) {
      for (var attempt = 1; attempt <= maxTries; attempt++) {
        attempts++;
        var order = shuffle(working, mulberry(attempt * 7919 + working.length * 31));
        var layout = generateLayout(order.map(function (w) { return { clue: w.c, answer: norm(w.w) }; }));
        var a = analyse(layout.result);
        lastCross = a.cross;
        if (a.conflicts === 0 && a.isolated.length === 0 && layout.result.length >= Math.min(target, working.length)) {
          console.log('[لغز] نجح: محاولات=' + attempts + '، كلمات=' + layout.result.length + (dropped.length ? '، مشالة=' + dropped.join('،') : ''));
          return { ok: true, layout: layout, attempts: attempts, dropped: dropped, pool: working };
        }
      }
      var sorted = working.slice().sort(function (x, y) {
        return (lastCross[norm(x.w)] || 0) - (lastCross[norm(y.w)] || 0);
      });
      dropped.push(sorted[0].w);
      working = working.filter(function (w) { return w.w !== sorted[0].w; });
    }
    console.log('[لغز] فشل بعد ' + attempts + ' محاولة');
    return { ok: false, attempts: attempts, dropped: dropped };
  }

  /* ── الحالة ── */
  var S = { words: [], cells: new Map(), rows: 0, cols: 0, order: [], current: null };

  function newPuzzle() {
    var target = 12 + Math.floor(Math.random() * 3);          // ١٢–١٤ كلمة
    var pool = shuffle(window.WORDS, Math.random).slice(0, target);
    var built = buildPuzzle(pool, target, 20);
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
    var host = board.parentElement;
    var avail = (host ? host.clientWidth : 360) - 30;
    var size = Math.max(22, Math.min(44, Math.floor(avail / S.cols)));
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
      if (prev && prev.input) { prev.input.focus(); prev.input.value = ''; updateProgress(); }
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
      words: S.words.map(function (w) {
        return { answer: w.answer, display: w.display, dir: w.dir, num: w.num,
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
  newPuzzle();
})();
