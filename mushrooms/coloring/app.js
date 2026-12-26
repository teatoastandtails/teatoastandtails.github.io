/* Creepy Cute Coloring Studio - tap-to-fill coloring app
   Plain web page, no build step. 54 pages, each one loaded only when picked.
   The fill map for every page is computed at build time (mask/mN.png). */
(() => {
  'use strict';

  const PAGES = [{"n":1,"name":"Kitchen Baking","slug":"kitchen-baking"},{"n":2,"name":"Bedroom Bedtime","slug":"bedroom-bedtime"},{"n":3,"name":"Bath Time","slug":"bath-time"},{"n":4,"name":"Library Reading","slug":"library-reading"},{"n":5,"name":"Laundry Day","slug":"laundry-day"},{"n":6,"name":"Gourd Patch","slug":"gourd-patch"},{"n":7,"name":"Potion Brewing","slug":"potion-brewing"},{"n":8,"name":"Garden Dusk","slug":"garden-dusk"},{"n":9,"name":"Rooftop Night","slug":"rooftop-night"},{"n":10,"name":"Tea Party","slug":"tea-party"},{"n":11,"name":"Attic","slug":"attic"},{"n":12,"name":"Root Cellar","slug":"root-cellar"},{"n":13,"name":"Greenhouse","slug":"greenhouse"},{"n":14,"name":"Sewing Room","slug":"sewing-room"},{"n":15,"name":"Treehouse","slug":"treehouse"},{"n":16,"name":"Porch Rain","slug":"porch-rain"},{"n":17,"name":"Snowy Window","slug":"snowy-window"},{"n":18,"name":"Birthday Party","slug":"birthday-party"},{"n":19,"name":"Picnic","slug":"picnic"},{"n":20,"name":"Snail Caravan","slug":"snail-caravan"},{"n":21,"name":"Market Stall","slug":"market-stall"},{"n":22,"name":"Bakery Shop","slug":"bakery-shop"},{"n":23,"name":"Bookshop","slug":"bookshop"},{"n":24,"name":"Post Office","slug":"post-office"},{"n":25,"name":"Clock Tower","slug":"clock-tower"},{"n":26,"name":"Lighthouse","slug":"lighthouse"},{"n":27,"name":"Pond Fishing","slug":"pond-fishing"},{"n":28,"name":"Beehive Garden","slug":"beehive-garden"},{"n":29,"name":"Windmill","slug":"windmill"},{"n":30,"name":"Pottery Studio","slug":"pottery-studio"},{"n":31,"name":"Weaving Room","slug":"weaving-room"},{"n":32,"name":"Map Room","slug":"map-room"},{"n":33,"name":"Candle Workshop","slug":"candle-workshop"},{"n":34,"name":"Sweet Shop","slug":"sweet-shop"},{"n":35,"name":"Schoolroom","slug":"schoolroom"},{"n":36,"name":"Herb Apothecary","slug":"herb-apothecary"},{"n":37,"name":"Hilltop Stars","slug":"hilltop-stars"},{"n":38,"name":"Pumpkin Carving","slug":"pumpkin-carving"},{"n":39,"name":"Snowman Garden","slug":"snowman-garden"},{"n":40,"name":"Campfire","slug":"campfire"},{"n":41,"name":"Lantern Parade","slug":"lantern-parade"},{"n":42,"name":"Boathouse","slug":"boathouse"},{"n":43,"name":"Haunted Hallway","slug":"haunted-hallway"},{"n":44,"name":"Under The Bed","slug":"under-the-bed"},{"n":45,"name":"Graveyard Garden","slug":"graveyard-garden"},{"n":46,"name":"Skull Shelf","slug":"skull-shelf"},{"n":47,"name":"Doll Workshop","slug":"doll-workshop"},{"n":48,"name":"Doll Tea Party","slug":"doll-tea-party"},{"n":49,"name":"Spellbook","slug":"spellbook"},{"n":50,"name":"Broom Cupboard","slug":"broom-cupboard"},{"n":51,"name":"Train Window","slug":"train-window"},{"n":52,"name":"Music Room","slug":"music-room"},{"n":53,"name":"Pond Boat","slug":"pond-boat"},{"n":54,"name":"Fireplace Finale","slug":"fireplace-finale"}];

  const COLORS = [
    '#FF7BAC', '#FF5C5C', '#FF9F45', '#FFD93D',
    '#B6E36B', '#3FCB9B', '#4FC3F7', '#5B7CFA',
    '#9B6BF0', '#C98B6B', '#9E9E9E', '#1F1F1F'
  ];

  const BIG_REGION = 0.25;   // a region bigger than 25% of the page asks for a second tap
  const MAX_SCALE = 8;
  const STORE_KEY = 'ccm-studio-v1';
  const HOWTO_KEY = 'ccm-howto-v1';
  const MAX_HISTORY = 80;

  const stage    = document.getElementById('stage');
  const canvas   = document.getElementById('paint');
  const ctx      = canvas.getContext('2d', { alpha: false });
  const paletteEl= document.getElementById('palette');
  const toastEl  = document.getElementById('toast');
  const hintEl   = document.getElementById('hint');
  const badgeEl  = document.getElementById('zoomBadge');
  const btnEraser= document.getElementById('btnEraser');
  const btnUndo  = document.getElementById('btnUndo');
  const btnReset = document.getElementById('btnReset');
  const btnSave  = document.getElementById('btnSave');
  const pageLabel= document.getElementById('pageLabel');
  const btnPrev  = document.getElementById('btnPrev');
  const btnNext  = document.getElementById('btnNext');
  const sheet    = document.getElementById('sheet');
  const sheetGrid= document.getElementById('sheetGrid');
  const sheetClose = document.getElementById('sheetClose');
  const howto    = document.getElementById('howto');
  const howtoGo  = document.getElementById('howtoGo');
  const btnHelp  = document.getElementById('btnHelp');
  const loader   = document.getElementById('loader');

  const S = {
    pages: new Map(),      // page number -> state
    cur: 1,
    color: COLORS[0],
    tool: 'fill',
    view: { s: 1, tx: 0, ty: 0, cw: 0, ch: 0 },
    pendingBig: null,
    resetArm: 0,
    loading: false,
    hintShown: false,
    saved: {}              // page number -> [{s,c}] for reload
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  let toastTimer = 0;
  function toast(msg, ms = 2200) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  /* ---------------------------------------------------------- page building */

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('could not load ' + src));
      img.src = src;
    });
  }

  function buildPage(meta, img, maskImg) {
    const W = img.naturalWidth, H = img.naturalHeight;
    const probe = document.createElement('canvas');
    probe.width = W; probe.height = H;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    pctx.drawImage(maskImg, 0, 0, W, H);
    const src = pctx.getImageData(0, 0, W, H).data;
    const boundary = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) boundary[i] = src[p] < 128 ? 1 : 0;

    const fillCanvas = document.createElement('canvas');
    fillCanvas.width = W; fillCanvas.height = H;
    const fillCtx = fillCanvas.getContext('2d', { willReadFrequently: true });
    const fillData = fillCtx.createImageData(W, H);

    return {
      meta, img, W, H, boundary, fillCanvas, fillCtx, fillData,
      mask: new Uint8Array(W * H),
      stack: new Int32Array(W * H),
      history: []
    };
  }

  async function getPage(n) {
    if (S.pages.has(n)) return S.pages.get(n);
    const meta = PAGES.find((p) => p.n === n);
    const [img, maskImg] = await Promise.all([loadImage('img/p' + n + '.png'), loadImage('mask/m' + n + '.png')]);
    const ps = buildPage(meta, img, maskImg);
    S.pages.set(n, ps);
    return ps;
  }

  /* -------------------------------------------------------------- flood fill */

  function floodFill(ps, seed) {
    const { W, H, boundary, mask, stack } = ps;
    mask.fill(0);
    if (boundary[seed]) return { mask, count: 0 };

    let count = 0, sp = 0;
    mask[seed] = 2;
    stack[sp++] = seed;

    while (sp > 0) {
      const p = stack[--sp];
      if (mask[p] === 1) continue;
      const rowStart = p - (p % W);
      let xl = p - rowStart, xr = xl;
      while (xl > 0 && !boundary[rowStart + xl - 1] && mask[rowStart + xl - 1] !== 1) xl--;
      while (xr < W - 1 && !boundary[rowStart + xr + 1] && mask[rowStart + xr + 1] !== 1) xr++;
      for (let i = xl; i <= xr; i++) { mask[rowStart + i] = 1; count++; }
      for (let k = 0; k < 2; k++) {
        const y = (rowStart / W) + (k ? 1 : -1);
        if (y < 0 || y >= H) continue;
        const rs = y * W;
        let inSpan = false;
        for (let i = xl; i <= xr; i++) {
          const idx = rs + i;
          const open = !boundary[idx] && mask[idx] === 0;
          if (open) { if (!inSpan) { mask[idx] = 2; stack[sp++] = idx; inSpan = true; } }
          else inSpan = false;
        }
      }
    }

    // tuck one pixel under the line so no white halo shows at the edge
    const add = [];
    for (let y = 0; y < H; y++) {
      const rs = y * W;
      for (let x = 0; x < W; x++) {
        const i = rs + x;
        if (mask[i] !== 1) continue;
        if (x > 0 && !mask[i - 1] && boundary[i - 1]) add.push(i - 1);
        if (x < W - 1 && !mask[i + 1] && boundary[i + 1]) add.push(i + 1);
        if (y > 0 && !mask[i - W] && boundary[i - W]) add.push(i - W);
        if (y < H - 1 && !mask[i + W] && boundary[i + W]) add.push(i + W);
      }
    }
    for (let k = 0; k < add.length; k++) {
      const i = add[k];
      if (mask[i] !== 1) { mask[i] = 1; count++; }
    }
    return { mask, count };
  }

  function paintMask(ps, mask, rgb) {
    const d = ps.fillData.data, n = ps.W * ps.H;
    if (rgb) {
      const r = rgb[0], g = rgb[1], b = rgb[2];
      for (let i = 0; i < n; i++) if (mask[i] === 1) { const p = i * 4; d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; }
    } else {
      for (let i = 0; i < n; i++) if (mask[i] === 1) d[i * 4 + 3] = 0;
    }
    ps.fillCtx.putImageData(ps.fillData, 0, 0);
  }

  function nearestPaper(ps, x, y, radius) {
    const { W, H, boundary } = ps;
    for (let r = 1; r <= radius; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const i = ny * W + nx;
          if (!boundary[i]) return i;
        }
      }
    }
    return -1;
  }

  /* ------------------------------------------------------------------ render */

  function render() {
    const ps = S.pages.get(S.cur);
    if (!ps) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ps.W, ps.H);
    ctx.drawImage(ps.fillCanvas, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(ps.img, 0, 0, ps.W, ps.H);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* -------------------------------------------------------------------- fill */

  function fillAtImage(x, y) {
    const ps = S.pages.get(S.cur);
    if (!ps) return null;
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= ps.W || y >= ps.H) return null;

    let seed = y * ps.W + x;
    if (ps.boundary[seed]) {
      seed = nearestPaper(ps, x, y, 14);
      if (seed < 0) { toast('That is a line - tap inside an area'); return null; }
    }

    const res = floodFill(ps, seed);
    if (!res.count) return null;

    const frac = res.count / (ps.W * ps.H);
    const now = performance.now();
    const armed = S.pendingBig && S.pendingBig.page === S.cur && S.pendingBig.seed === seed && now - S.pendingBig.t < 5000;
    if (frac > BIG_REGION && !armed) {
      S.pendingBig = { page: S.cur, seed, t: now };
      toast('That area is most of the page. Tap it again to fill it anyway.', 2600);
      return { big: true, count: res.count };
    }
    S.pendingBig = null;
    return applyRegion(ps, seed, res, S.tool === 'erase' ? null : S.color);
  }

  function applyRegion(ps, seed, res, color) {
    const p = seed * 4, d = ps.fillData.data;
    const prev = [d[p], d[p + 1], d[p + 2], d[p + 3]];
    const rgb = color ? hexToRgb(color) : null;
    if (rgb && prev[3] === 255 && prev[0] === rgb[0] && prev[1] === rgb[1] && prev[2] === rgb[2]) return { noop: true, count: res.count };
    if (!rgb && prev[3] === 0) return { noop: true, count: res.count };

    paintMask(ps, res.mask, rgb);
    ps.history.push({ seed, prev, color: rgb ? color : null });
    if (ps.history.length > MAX_HISTORY) ps.history.shift();
    render();
    persist();
    if (!S.hintShown) { S.hintShown = true; hintEl.classList.add('gone'); }
    return { filled: true, count: res.count, color: color || null };
  }

  function undo() {
    const ps = S.pages.get(S.cur);
    if (!ps) return;
    const h = ps.history.pop();
    if (!h) { toast('Nothing to undo'); return; }
    const res = floodFill(ps, h.seed);
    paintMask(ps, res.mask, h.prev[3] === 0 ? null : [h.prev[0], h.prev[1], h.prev[2]]);
    render();
    persist();
  }

  function resetPage() {
    const ps = S.pages.get(S.cur);
    if (!ps) return;
    if (!ps.history.length) { toast('This page is already empty'); return; }
    const now = performance.now();
    if (now - S.resetArm > 3000) {
      S.resetArm = now;
      btnReset.classList.add('armed');
      toast('Tap Reset again to clear this page');
      setTimeout(() => btnReset.classList.remove('armed'), 3000);
      return;
    }
    S.resetArm = 0;
    btnReset.classList.remove('armed');
    ps.history.length = 0;
    ps.fillData.data.fill(0);
    ps.fillCtx.putImageData(ps.fillData, 0, 0);
    render();
    persist();
    toast('Page cleared');
  }

  /* -------------------------------------------------------------------- save */

  function composeBlob(ps) {
    const out = document.createElement('canvas');
    out.width = ps.W; out.height = ps.H;
    const o = out.getContext('2d');
    o.fillStyle = '#ffffff';
    o.fillRect(0, 0, ps.W, ps.H);
    o.drawImage(ps.fillCanvas, 0, 0);
    o.globalCompositeOperation = 'multiply';
    o.drawImage(ps.img, 0, 0, ps.W, ps.H);
    o.globalCompositeOperation = 'source-over';
    return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  }

  async function save() {
    const ps = S.pages.get(S.cur);
    if (!ps) return;
    const blob = await composeBlob(ps);
    if (!blob) { toast('Could not make the image'); return; }
    const name = 'creepy-cute-' + String(ps.meta.n).padStart(2, '0') + '-' + ps.meta.slug + '.png';
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'My Creepy Cute picture' }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Saved. Check your downloads or photos.');
  }

  /* -------------------------------------------------------------------- view */

  function fitSize() {
    const ps = S.pages.get(S.cur);
    const sw = stage.clientWidth, sh = stage.clientHeight;
    if (!ps || !sw || !sh) return;
    const pad = 10;
    const k = Math.min((sw - pad * 2) / ps.W, (sh - pad * 2) / ps.H);
    S.view.cw = Math.round(ps.W * k);
    S.view.ch = Math.round(ps.H * k);
    canvas.style.width = S.view.cw + 'px';
    canvas.style.height = S.view.ch + 'px';
    layout();
  }

  function layout() {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const { cw, ch } = S.view;
    canvas.style.left = Math.round((sw - cw) / 2) + 'px';
    canvas.style.top = Math.round((sh - ch) / 2) + 'px';
    clampView();
    applyView();
  }

  function clampView() {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const { cw, ch, s } = S.view;
    const ox = (sw - cw) / 2, oy = (sh - ch) / 2;
    const w = cw * s, h = ch * s;
    let left = ox + S.view.tx, top = oy + S.view.ty;
    if (w <= sw) left = (sw - w) / 2; else left = clamp(left, sw - w, 0);
    if (h <= sh) top = (sh - h) / 2; else top = clamp(top, sh - h, 0);
    S.view.tx = left - ox; S.view.ty = top - oy;
  }

  function applyView() {
    const { s, tx, ty } = S.view;
    canvas.style.transform = `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${s})`;
    if (s > 1.02) { badgeEl.hidden = false; badgeEl.textContent = Math.round(s * 100) + '%  Fit'; }
    else badgeEl.hidden = true;
  }

  function zoomAt(clientX, clientY, nextScale) {
    const s = S.view.s;
    const ns = clamp(nextScale, 1, MAX_SCALE);
    if (Math.abs(ns - s) < 0.0005) return;
    const rect = canvas.getBoundingClientRect();
    const ix = (clientX - rect.left) / s, iy = (clientY - rect.top) / s;
    S.view.s = ns;
    const sr = stage.getBoundingClientRect();
    const ox = (stage.clientWidth - S.view.cw) / 2, oy = (stage.clientHeight - S.view.ch) / 2;
    S.view.tx = (clientX - sr.left) - ix * ns - ox;
    S.view.ty = (clientY - sr.top) - iy * ns - oy;
    clampView(); applyView();
  }

  function fitView() { S.view.s = 1; S.view.tx = 0; S.view.ty = 0; layout(); }

  /* ---------------------------------------------------------------- pointers */

  const pointers = new Map();
  let gesture = null, pinch = null;

  function pinchInfo() {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas && e.target !== stage) return;
    stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      gesture = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, pinch: false, t: performance.now() };
    } else if (pointers.size === 2) {
      if (gesture) gesture.pinch = true;
      pinch = pinchInfo();
    }
  }, { passive: true });

  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size >= 2 && pinch) {
      const p = pinchInfo();
      if (pinch.dist > 6) zoomAt(p.cx, p.cy, S.view.s * (p.dist / pinch.dist));
      S.view.tx += p.cx - pinch.cx; S.view.ty += p.cy - pinch.cy;
      clampView(); applyView();
      pinch = p;
      return;
    }
    if (gesture) {
      const dx = e.clientX - gesture.lx, dy = e.clientY - gesture.ly;
      if (!gesture.moved && Math.hypot(e.clientX - gesture.sx, e.clientY - gesture.sy) > 7) gesture.moved = true;
      if (gesture.moved && S.view.s > 1.001) { S.view.tx += dx; S.view.ty += dy; clampView(); applyView(); }
      gesture.lx = e.clientX; gesture.ly = e.clientY;
    }
  }, { passive: true });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      const g = gesture;
      gesture = null;
      if (!g || g.pinch || g.moved) return;
      if (performance.now() - g.t > 700) return;
      tapAt(g.sx, g.sy);
    } else if (gesture) gesture.moved = true;
  }
  stage.addEventListener('pointerup', endPointer, { passive: true });
  stage.addEventListener('pointercancel', endPointer, { passive: true });

  function tapAt(clientX, clientY) {
    const ps = S.pages.get(S.cur);
    if (!ps) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (clientX - rect.left) / rect.width * ps.W;
    const y = (clientY - rect.top) / rect.height * ps.H;
    if (x < 0 || y < 0 || x >= ps.W || y >= ps.H) return;
    fillAtImage(x, y);
  }

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, S.view.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)));
  }, { passive: false });

  badgeEl.addEventListener('click', fitView);

  /* ------------------------------------------------------------- persistence */

  function persist() {
    try {
      const pages = {};
      S.pages.forEach((ps, n) => { if (ps.history.length) pages[n] = ps.history.map((h) => ({ s: h.seed, c: h.color })); });
      localStorage.setItem(STORE_KEY, JSON.stringify({ cur: S.cur, pages }));
    } catch (err) { /* private mode: colouring still works */ }
  }

  function storedOps() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const data = raw ? JSON.parse(raw) : null;
      return data && data.pages ? data : { cur: 1, pages: {} };
    } catch (err) { return { cur: 1, pages: {} }; }
  }

  function replay(ps) {
    const ops = storedOps().pages[ps.meta.n];
    if (!Array.isArray(ops) || !ops.length) return;
    ops.forEach((op) => {
      if (!op || typeof op.s !== 'number') return;
      const res = floodFill(ps, op.s);
      if (res.count) applyRegion(ps, op.s, res, op.c || null);
    });
  }

  /* ------------------------------------------------------------------- pages */

  async function goPage(n, opts) {
    if (S.loading) return;
    if (!PAGES.some((p) => p.n === n)) return;
    const known = S.pages.has(n);
    S.loading = true;
    if (!known) loader.hidden = false;
    try {
      const ps = await getPage(n);
      S.cur = n;
      S.pendingBig = null;
      canvas.width = ps.W; canvas.height = ps.H;
      if (!known) replay(ps);
      fitSize();
      render();
      updatePageLabel();
      persist();
      closeSheet();
    } catch (err) {
      toast('Could not load that picture');
    } finally {
      S.loading = false;
      loader.hidden = true;
    }
  }

  function updatePageLabel() {
    const meta = PAGES.find((p) => p.n === S.cur);
    pageLabel.textContent = S.cur + ' / ' + PAGES.length + (meta ? '  ·  ' + meta.name : '');
    btnPrev.disabled = S.cur <= 1;
    btnNext.disabled = S.cur >= PAGES.length;
    [...sheetGrid.children].forEach((el) => el.setAttribute('aria-current', el.dataset.n === String(S.cur) ? 'true' : 'false'));
  }

  function buildSheet() {
    if (sheetGrid.childElementCount) return;
    const frag = document.createDocumentFragment();
    PAGES.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pcell';
      b.dataset.n = String(p.n);
      b.setAttribute('aria-label', 'Picture ' + p.n + ': ' + p.name);
      const im = document.createElement('img');
      im.src = 'thumb/t' + p.n + '.jpg';
      im.loading = 'lazy';
      im.alt = '';
      im.width = 96; im.height = 124;
      const num = document.createElement('span');
      num.textContent = String(p.n);
      b.append(im, num);
      b.addEventListener('click', () => goPage(p.n));
      frag.appendChild(b);
    });
    sheetGrid.appendChild(frag);
  }

  function openSheet() { buildSheet(); sheet.hidden = false; sheetClose.focus(); }
  function closeSheet() { sheet.hidden = true; }

  /* ----------------------------------------------------------------- how-to */

  function showHowTo() { howto.hidden = false; }
  function hideHowTo() {
    howto.hidden = true;
    try { localStorage.setItem(HOWTO_KEY, 'seen'); } catch (err) {}
  }

  /* --------------------------------------------------------------- host badge */

  function watchHostBadge() {
    const check = () => {
      const has = !!document.getElementById('nl-badge-frame');
      document.body.classList.toggle('has-badge', has);
      return has;
    };
    if (check()) return;
    const mo = new MutationObserver(() => { if (check()) mo.disconnect(); });
    mo.observe(document.body, { childList: true });
    setTimeout(() => { check(); mo.disconnect(); }, 15000);
  }

  /* -------------------------------------------------------------------- boot */

  function buildUI() {
    COLORS.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', 'Colour ' + (i + 1));
      b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      b.addEventListener('click', () => setColor(c, b));
      paletteEl.appendChild(b);
    });
  }

  function setColor(c, btn) {
    S.color = c;
    if (S.tool === 'erase') setTool('fill');
    [...paletteEl.children].forEach((el) => el.setAttribute('aria-pressed', el === btn ? 'true' : 'false'));
  }

  function setTool(t) {
    S.tool = t;
    btnEraser.setAttribute('aria-pressed', t === 'erase' ? 'true' : 'false');
  }

  btnEraser.addEventListener('click', () => {
    setTool(S.tool === 'erase' ? 'fill' : 'erase');
    if (S.tool === 'erase') toast('Eraser: tap an area to clear it');
  });
  btnUndo.addEventListener('click', undo);
  btnReset.addEventListener('click', resetPage);
  btnSave.addEventListener('click', save);
  btnPrev.addEventListener('click', () => goPage(Math.max(1, S.cur - 1)));
  btnNext.addEventListener('click', () => goPage(Math.min(PAGES.length, S.cur + 1)));
  pageLabel.addEventListener('click', openSheet);
  sheetClose.addEventListener('click', closeSheet);
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  howtoGo.addEventListener('click', hideHowTo);
  howto.addEventListener('click', (e) => { if (e.target === howto) hideHowTo(); });
  btnHelp.addEventListener('click', showHowTo);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSheet(); if (!howto.hidden) hideHowTo(); }
  });
  window.addEventListener('resize', fitSize);
  window.addEventListener('orientationchange', () => setTimeout(fitSize, 250));

  async function boot() {
    buildUI();
    watchHostBadge();
    const data = storedOps();
    const start = PAGES.some((p) => p.n === data.cur) ? data.cur : 1;
    await goPage(start);
    fitView();
    let seen = false;
    try { seen = localStorage.getItem(HOWTO_KEY) === 'seen'; } catch (err) {}
    if (!seen) showHowTo();
    setTimeout(() => hintEl.classList.add('gone'), 8000);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ------------------------------------------------------------- test hooks */

  window.__cc = {
    fillAtImage, tapAt, undo, save,
    reset: resetPage,
    goPage,
    setColor: (c) => setColor(c, [...paletteEl.children][COLORS.indexOf(c)] || null),
    setTool,
    fitView, zoomAt, openSheet, closeSheet, showHowTo, hideHowTo,
    get howToVisible() { return !howto.hidden; },
    get pageCount() { return PAGES.length; },
    get pageIndex() { return S.cur; },
    get loadedPages() { return [...S.pages.keys()]; },
    get view() { return { ...S.view }; },
    get history() { const ps = S.pages.get(S.cur); return ps ? ps.history.map((h) => ({ seed: h.seed, color: h.color })) : []; },
    pixel(x, y) { const ps = S.pages.get(S.cur); const p = (Math.round(y) * ps.W + Math.round(x)) * 4; const d = ps.fillData.data; return [d[p], d[p + 1], d[p + 2], d[p + 3]]; },
    composite(x, y) { const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data; return [d[0], d[1], d[2], d[3]]; },
    regionAt(x, y) {
      const ps = S.pages.get(S.cur);
      const seed = Math.round(y) * ps.W + Math.round(x);
      if (ps.boundary[seed]) return null;
      const res = floodFill(ps, seed);
      let h = 2166136261;
      for (let i = 0; i < res.mask.length; i++) if (res.mask[i] === 1) { h ^= i; h = Math.imul(h, 16777619); }
      return { count: res.count, frac: res.count / (ps.W * ps.H), hash: (h >>> 0).toString(16), seed };
    },
    get size() { const ps = S.pages.get(S.cur); return { w: ps.W, h: ps.H }; },
    ready: () => S.pages.has(S.cur)
  };

  boot();
})();
