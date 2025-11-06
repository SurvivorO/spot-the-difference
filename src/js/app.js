// Full game logic with restartable timer, click feedback, and test hints.

(async function () {
  async function loadConfig() {
    const raw = new URLSearchParams(location.search).get('level');
    const allowed = ['level1', 'level2', 'level3'];
    const level = allowed.includes(raw) ? raw : 'level1';

    if (raw && !allowed.includes(raw)) {
      const p = new URL(location.href);
      p.searchParams.set('level', 'level1');
      history.replaceState(null, '', p.toString());
    } else if (!raw) {
      const p = new URL(location.href);
      if (!p.searchParams.get('level')) p.searchParams.set('level', 'level1');
      history.replaceState(null, '', p.toString());
    }

    const path = `data/levels/${level}.json`;
    async function tryFetch(p) {
      try {
        const res = await fetch(p);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        console.warn('fetch failed', p, err);
        return null;
      }
    }

    let cfg = await tryFetch(path) || await tryFetch('src/' + path);
    if (!cfg) throw new Error(`Failed to load ${path}`);

    if (cfg.images) {
      for (const k in cfg.images) {
        if (typeof cfg.images[k] === 'string') cfg.images[k] = cfg.images[k].replace(/^\/+/, '');
      }
    }
    return cfg;
  }

  function loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });
  }

  function makeCanvas() {
    const c = document.createElement('canvas');
    c.className = 'spot-overlay';
    c.style.position = 'absolute';
    c.style.left = '0';
    c.style.top = '0';
    c.style.pointerEvents = 'none';
    return c;
  }

  function relRectToDisplay(r, overlay) {
    const nat = overlay.natural;
    const abs = { x: r.x * nat.width, y: r.y * nat.height, w: r.width * nat.width, h: r.height * nat.height };
    const imgRect = overlay.imgEl.getBoundingClientRect();
    const canvasRect = overlay.canvas.getBoundingClientRect();
    const ox = imgRect.left - canvasRect.left;
    const oy = imgRect.top - canvasRect.top;
    const sx = imgRect.width / nat.width;
    const sy = imgRect.height / nat.height;
    return { x: abs.x * sx + ox, y: abs.y * sy + oy, w: abs.w * sx, h: abs.h * sy };
  }

  function relPointToDisplay(rx, ry, overlay) {
    const nat = overlay.natural;
    const ax = rx * nat.width, ay = ry * nat.height;
    const imgRect = overlay.imgEl.getBoundingClientRect();
    const canvasRect = overlay.canvas.getBoundingClientRect();
    const ox = imgRect.left - canvasRect.left, oy = imgRect.top - canvasRect.top;
    const sx = imgRect.width / nat.width, sy = imgRect.height / nat.height;
    return { x: ax * sx + ox, y: ay * sy + oy };
  }

  try {
    const config = await loadConfig();
    const containers = Array.from(document.querySelectorAll('.image-container'));
    if (containers.length < 2) throw new Error('Need two .image-container');

    const timerEl = document.getElementById('timer');
    const scoreEl = document.getElementById('score');
    const foundEl = document.getElementById('found');
    const playBtn = document.getElementById('playBtn');
    const showHints = document.getElementById('showHints');

    const state = {
      diffs: config.differences || [],
      found: new Set(),
      overlays: [],
      score: 0,
      timer: { running: false, start: 0, elapsed: 0, id: null },
      hints: false
    };

    const [imgA, imgB] = await Promise.all([loadImage(config.images.image1), loadImage(config.images.image2)]);

    containers.forEach((cont, i) => {
      cont.innerHTML = '';
      cont.style.position = 'relative';
      cont.style.overflow = 'hidden';

      const img = document.createElement('img');
      img.src = i === 0 ? imgA.src : imgB.src;
      img.alt = `game-img-${i + 1}`;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'contain';
      img.style.display = 'block';
      cont.appendChild(img);

      const canvas = makeCanvas();
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      cont.appendChild(canvas);

      state.overlays.push({ cont, imgEl: img, canvas, natural: { width: (i === 0 ? imgA.naturalWidth : imgB.naturalWidth), height: (i === 0 ? imgA.naturalHeight : imgB.naturalHeight) } });
    });

    function resize() {
      state.overlays.forEach(o => {
        const rect = o.cont.getBoundingClientRect();
        o.canvas.width = Math.max(1, Math.round(rect.width));
        o.canvas.height = Math.max(1, Math.round(rect.height));
        o.canvas.style.width = o.canvas.width + 'px';
        o.canvas.style.height = o.canvas.height + 'px';
      });
      draw();
    }

    function clear(c) {
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
    }

    function drawBox(c, rect, color, alpha = 0.3) {
      const ctx = c.getContext('2d');
      ctx.save();
      ctx.fillStyle = `rgba(${color},${alpha})`;
      ctx.strokeStyle = `rgba(${color},0.95)`;
      ctx.lineWidth = Math.max(2, c.width * 0.005);
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }

    function drawHint(c, rect) {
      const ctx = c.getContext('2d');
      ctx.save();
      ctx.strokeStyle = 'rgba(50,130,255,0.85)';
      ctx.lineWidth = Math.max(1, c.width * 0.004);
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }

    function drawCircle(c, x, y, hit) {
      const ctx = c.getContext('2d');
      const r = Math.max(8, c.width * 0.03);
      ctx.save();
      ctx.fillStyle = hit ? 'rgba(0,180,50,0.25)' : 'rgba(220,60,60,0.22)';
      ctx.strokeStyle = hit ? 'rgba(0,180,50,0.95)' : 'rgba(220,60,60,0.95)';
      ctx.lineWidth = Math.max(2, c.width * 0.008);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      setTimeout(() => draw(), 600);
    }

    function draw() {
      state.overlays.forEach(o => clear(o.canvas));
      state.found.forEach(i => {
        const r = state.diffs[i];
        state.overlays.forEach(o => {
          const d = relRectToDisplay(r, o);
          drawBox(o.canvas, d, '255,195,50', 0.18);
        });
      });
      if (state.hints) {
        state.diffs.forEach((r, i) => {
          state.overlays.forEach(o => {
            const d = relRectToDisplay(r, o);
            drawHint(o.canvas, d);
          });
        });
      }
    }

    function update() {
      if (scoreEl) scoreEl.textContent = `Score: ${state.score}`;
      if (foundEl) foundEl.textContent = `Found: ${state.found.size}/${state.diffs.length}`;
    }

    function complete(txt) {
      const m = document.getElementById('msg');
      if (m) m.remove();
      const el = document.createElement('div');
      el.id = 'msg';
      el.textContent = txt || `All found! Score: ${state.score}`;
      el.style.color = '#0073b5';
      el.style.fontWeight = '700';
      el.style.marginTop = '0.5rem';
      const hdr = document.querySelector('.header') || document.body;
      hdr.insertAdjacentElement('afterend', el);
    }

    function click(e) {
      const cont = e.currentTarget;
      const o = state.overlays.find(x => x.cont === cont);
      if (!o) return;

      const imgR = o.imgEl.getBoundingClientRect();
      const cx = e.clientX - imgR.left, cy = e.clientY - imgR.top;
      const rx = cx / imgR.width, ry = cy / imgR.height;

      let hit = -1;
      for (let i = 0; i < state.diffs.length; i++) {
        if (state.found.has(i)) continue;
        const d = state.diffs[i];
        if (rx >= d.x && rx <= d.x + d.width && ry >= d.y && ry <= d.y + d.height) {
          hit = i;
          break;
        }
      }

      state.overlays.forEach(o2 => {
        if (hit !== -1) {
          const r = state.diffs[hit];
          const cr = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          const dp = relPointToDisplay(cr.x, cr.y, o2);
          drawCircle(o2.canvas, dp.x, dp.y, true);
        } else {
          const dp = relPointToDisplay(rx, ry, o2);
          drawCircle(o2.canvas, dp.x, dp.y, false);
        }
      });

      if (hit === -1) return;

      state.found.add(hit);
      state.score += 10;
      update();
      draw();

      if (state.found.size === state.diffs.length) {
        stop();
        complete();
      }
    }

    state.overlays.forEach(o => {
      o.cont.style.cursor = 'pointer';
      o.cont.addEventListener('click', click);
    });

    function fmt(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    function tick() {
      const now = Date.now();
      state.timer.elapsed = Math.floor((now - state.timer.start) / 1000);
      if (config.timeLimitSeconds) {
        const rem = Math.max(0, config.timeLimitSeconds - state.timer.elapsed);
        if (timerEl) timerEl.textContent = fmt(rem);
        if (rem === 0) {
          stop();
          complete('Time up!');
        }
      } else {
        if (timerEl) timerEl.textContent = fmt(state.timer.elapsed);
      }
    }

    function start() {
      if (state.timer.running) return;
      state.timer.running = true;
      state.timer.start = Date.now() - state.timer.elapsed * 1000;
      state.timer.id = setInterval(tick, 250);
      tick();
    }

    function stop() {
      state.timer.running = false;
      if (state.timer.id) {
        clearInterval(state.timer.id);
        state.timer.id = null;
      }
    }

    if (playBtn) {
      playBtn.addEventListener('click', () => {
        stop();
        state.found.clear();
        state.score = 0;
        state.timer.elapsed = 0;
        state.timer.start = Date.now();
        update();
        draw();
        if (config.timeLimitSeconds) {
          if (timerEl) timerEl.textContent = fmt(config.timeLimitSeconds);
          state.timer.start = Date.now();
        } else {
          if (timerEl) timerEl.textContent = fmt(0);
          state.timer.start = Date.now();
        }
        const m = document.getElementById('msg');
        if (m) m.remove();
        start();
      });
    }

    if (showHints) {
      showHints.checked = state.hints;
      showHints.addEventListener('change', e => {
        state.hints = !!e.target.checked;
        draw();
      });
    }

    if (config.timeLimitSeconds) {
      if (timerEl) timerEl.textContent = fmt(config.timeLimitSeconds);
    } else {
      if (timerEl) timerEl.textContent = fmt(0);
    }
    update();

    window.addEventListener('resize', () => requestAnimationFrame(resize));
    requestAnimationFrame(resize);
  } catch (err) {
    console.error('Init error:', err);
  }
})();