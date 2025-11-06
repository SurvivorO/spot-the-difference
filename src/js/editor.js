// Simple level editor: upload two images, draw boxes on left image, import/export JSON.

(function () {
  // helpers
  const $ = (s, ctx = document) => ctx.querySelector(s);
  const leftFile = $('#leftFile');
  const rightFile = $('#rightFile');
  const leftPreview = $('#leftPreview');
  const rightPreview = $('#rightPreview');
  const exportBtn = $('#exportBtn');
  const importBtn = $('#importBtn');
  const importFile = $('#importFile');
  const clearBtn = $('#clearBtn');
  const boxesList = $('#boxesList');
  const titleInput = $('#titleInput');
  const uploadStatus = $('#uploadStatus'); // <--- show feedback on image load

  let state = {
    imgLeft: null, // HTMLImageElement
    imgRight: null,
    imgLeftURL: null,
    imgRightURL: null,
    diffs: [] // { x,y,width,height } in natural (image) pixels for left image
  };

  // create overlay canvas for left (editor) and right (preview)
  function makeCanvas(parent) {
    const c = document.createElement('canvas');
    c.style.position = 'absolute';
    c.style.left = '0';
    c.style.top = '0';
    c.style.width = '100%';
    c.style.height = '100%';
    c.style.cursor = 'crosshair';
    parent.appendChild(c);
    return c;
  }

  const leftCanvas = makeCanvas(leftPreview);
  const rightCanvas = makeCanvas(rightPreview);

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ img, url });
      };
      img.onerror = (e) => reject(e);
      img.src = url;
    });
  }

  async function handleLeftFile(f) {
    const { img, url } = await loadImageFromFile(f);
    state.imgLeft = img;
    state.imgLeftURL = url;
    renderPreviews();
    resizeCanvases();
    renderEditor();
    if (uploadStatus) uploadStatus.textContent = `Left image loaded: ${f.name || 'image'}`;
  }

  async function handleRightFile(f) {
    const { img, url } = await loadImageFromFile(f);
    state.imgRight = img;
    state.imgRightURL = url;
    renderPreviews();
    resizeCanvases();
    renderEditor();
    if (uploadStatus) uploadStatus.textContent = `Right image loaded: ${f.name || 'image'}`;
  }

  leftFile.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    await handleLeftFile(f);
    e.target.value = '';
  });
  rightFile.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    await handleRightFile(f);
    e.target.value = '';
  });

  // wire visible buttons to file inputs
  document.querySelectorAll('.button').forEach(b => {
    // left chooser
    b.addEventListener('click', (ev) => {
      if (b === importBtn) { importFile.click(); return; }
      if (b === exportBtn) return;
      if (b === clearBtn) return;
      // noop
    });
  });

  // make the labelled buttons open the corresponding input
  document.querySelectorAll('label.button').forEach(l => {
    l.addEventListener('click', (ev) => {
      const input = l.querySelector('input[type=file]');
      if (input) input.click();
    });
  });

  // draw helpers
  function clearCanvas(c) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
  }

  function scaleRectToDisplay(rect, natural, displayW, displayH) {
    const sx = displayW / natural.width;
    const sy = displayH / natural.height;
    return {
      x: rect.x * sx,
      y: rect.y * sy,
      width: rect.width * sx,
      height: rect.height * sy
    };
  }

  function scaleDisplayToNatural(displayRect, natural, displayW, displayH) {
    return {
      x: Math.round(displayRect.x / displayW * natural.width),
      y: Math.round(displayRect.y / displayH * natural.height),
      width: Math.round(displayRect.width / displayW * natural.width),
      height: Math.round(displayRect.height / displayH * natural.height)
    };
  }

  // render the img elements into the preview containers
  function renderPreviews() {
    leftPreview.innerHTML = '';
    rightPreview.innerHTML = '';
    if (state.imgLeft) {
      const el = document.createElement('img');
      el.src = state.imgLeft.src;
      el.style.width = '100%';
      el.style.height = '100%';
      el.style.objectFit = 'contain';
      leftPreview.appendChild(el);
    } else {
      leftPreview.innerHTML = '<div style="color:#666;padding:12px;">Left image (drop/upload)</div>';
    }
    if (state.imgRight) {
      const el2 = document.createElement('img');
      el2.src = state.imgRight.src;
      el2.style.width = '100%';
      el2.style.height = '100%';
      el2.style.objectFit = 'contain';
      rightPreview.appendChild(el2);
    } else {
      rightPreview.innerHTML = '<div style="color:#666;padding:12px;">Right image (drop/upload)</div>';
    }

    // --- fix: ensure canvases exist and are on top of the images ---
    // re-append left/right canvases so they are not lost when innerHTML is set
    if (!leftPreview.contains(leftCanvas)) leftPreview.appendChild(leftCanvas);
    if (!rightPreview.contains(rightCanvas)) rightPreview.appendChild(rightCanvas);
    // make left canvas interactive (accept pointer events) and sit above image
    leftCanvas.style.pointerEvents = 'auto';
    leftCanvas.style.zIndex = '20';
    rightCanvas.style.pointerEvents = 'none';
    rightCanvas.style.zIndex = '10';

    // ensure sizes updated after DOM changes
    resizeCanvases();
  }

  // sizing for canvases: set actual pixel size to element size
  function resizeCanvases() {
    [leftCanvas, rightCanvas].forEach(c => {
      const rect = c.getBoundingClientRect();
      c.width = Math.max(1, Math.round(rect.width));
      c.height = Math.max(1, Math.round(rect.height));
    });
  }

  // editor drawing state
  let isDrawing = false;
  let startPt = null;
  let currentRect = null; // display coords {x,y,width,height}

  function getOffset(e, canvas) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  leftCanvas.addEventListener('pointerdown', (e) => {
    if (!state.imgLeft) return;
    isDrawing = true;
    const p = getOffset(e, leftCanvas);
    startPt = p;
    currentRect = { x: p.x, y: p.y, width: 0, height: 0 };
  });

  leftCanvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || !startPt) return;
    const p = getOffset(e, leftCanvas);
    const x = Math.min(startPt.x, p.x);
    const y = Math.min(startPt.y, p.y);
    const w = Math.abs(p.x - startPt.x);
    const h = Math.abs(p.y - startPt.y);
    currentRect = { x, y, width: w, height: h };
    renderEditor();
  });

  leftCanvas.addEventListener('pointerup', (e) => {
    if (!isDrawing) return;
    isDrawing = false;
    if (!currentRect || currentRect.width < 6 || currentRect.height < 6) {
      currentRect = null;
      renderEditor();
      return;
    }
    // convert display rect to RELATIVE coords (0–1) and save
    const nat = { width: state.imgLeft.naturalWidth, height: state.imgLeft.naturalHeight };
    const displayW = leftCanvas.width, displayH = leftCanvas.height;
    const absRect = scaleDisplayToNatural(currentRect, nat, displayW, displayH);
    // store as relative (0–1)
    const nrect = {
      x: absRect.x / nat.width,
      y: absRect.y / nat.height,
      width: absRect.width / nat.width,
      height: absRect.height / nat.height
    };
    state.diffs.push(nrect);
    currentRect = null;
    renderEditor();
    renderBoxesList();
  });

  leftCanvas.addEventListener('pointerleave', () => {
    if (isDrawing) { isDrawing = false; currentRect = null; renderEditor(); }
  });

  function renderEditor() {
    resizeCanvases();
    // left canvas: show existing boxes and current rect
    clearCanvas(leftCanvas);
    const ctx = leftCanvas.getContext('2d');
    if (state.imgLeft) {
      const natL = { width: state.imgLeft.naturalWidth, height: state.imgLeft.naturalHeight };
      state.diffs.forEach(d => {
        // convert relative (0–1) back to absolute natural coords for display
        const abs = { x: d.x * natL.width, y: d.y * natL.height, width: d.width * natL.width, height: d.height * natL.height };
        const disp = scaleRectToDisplay(abs, natL, leftCanvas.width, leftCanvas.height);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,80,80,0.9)';
        ctx.setLineDash([6,4]);
        ctx.lineWidth = Math.max(2, leftCanvas.width * 0.003);
        ctx.strokeRect(disp.x, disp.y, disp.width, disp.height);
        ctx.restore();
      });
      if (currentRect) {
        ctx.save();
        ctx.fillStyle = 'rgba(50,130,255,0.12)';
        ctx.strokeStyle = 'rgba(50,130,255,0.95)';
        ctx.lineWidth = 2;
        ctx.fillRect(currentRect.x, currentRect.y, currentRect.width, currentRect.height);
        ctx.strokeRect(currentRect.x, currentRect.y, currentRect.width, currentRect.height);
        ctx.restore();
      }
    }

    // right canvas: mirror boxes as preview
    clearCanvas(rightCanvas);
    if (state.imgRight && state.imgLeft) {
      const natR = { width: state.imgRight.naturalWidth, height: state.imgRight.naturalHeight };
      state.diffs.forEach(d => {
        // d is already relative (0–1), scale to right image natural coords
        const abs = { x: d.x * natR.width, y: d.y * natR.height, width: d.width * natR.width, height: d.height * natR.height };
        const disp = scaleRectToDisplay(abs, natR, rightCanvas.width, rightCanvas.height);
        const ctx2 = rightCanvas.getContext('2d');
        ctx2.save();
        ctx2.strokeStyle = 'rgba(90,200,120,0.95)';
        ctx2.lineWidth = Math.max(2, rightCanvas.width * 0.003);
        ctx2.setLineDash([6,4]);
        ctx2.strokeRect(disp.x, disp.y, disp.width, disp.height);
        ctx2.restore();
      });
    }
  }

  function renderBoxesList() {
    boxesList.innerHTML = '';
    if (state.diffs.length === 0) {
      boxesList.textContent = 'No boxes defined.';
      return;
    }
    state.diffs.forEach((d, i) => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.padding = '6px 8px';
      row.style.borderBottom = '1px solid #eee';
      // display relative coords (0–1 range) with 4 decimal places for readability
      row.innerHTML = `<div>#${i+1} x:${d.x.toFixed(4)} y:${d.y.toFixed(4)} w:${d.width.toFixed(4)} h:${d.height.toFixed(4)}</div>`;
      const del = document.createElement('button');
      del.textContent = 'Delete';
      del.className = 'button';
      del.style.background = '#c0392b';
      del.style.padding = '4px 8px';
      del.onclick = () => {
        state.diffs.splice(i, 1);
        renderBoxesList();
        renderEditor();
      };
      row.appendChild(del);
      boxesList.appendChild(row);
    });
  }

  // export JSON: embed images as dataURL (if present) so file is self-contained
  async function imageToDataURL(img) {
    if (!img) return null;
    // draw to canvas at natural size and get dataURL
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9);
  }

  exportBtn.addEventListener('click', async () => {
    const img1 = state.imgLeft ? await imageToDataURL(state.imgLeft) : null;
    const img2 = state.imgRight ? await imageToDataURL(state.imgRight) : null;
    const out = {
      gameTitle: titleInput.value || 'Untitled Level',
      timeLimitSeconds: 45,
      images: {
        image1: img1 || 'assets/image1.jpg',
        image2: img2 || 'assets/image2.jpg'
      },
      differences: state.diffs
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // import JSON: load images (data URLs or paths) and diffs
  importFile.addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const txt = await f.text();
    try {
      const j = JSON.parse(txt);
      titleInput.value = j.gameTitle || titleInput.value;
      if (j.images && j.images.image1) {
        // load data URL or path
        const img = new Image();
        img.onload = () => {
          state.imgLeft = img;
          state.imgLeftURL = j.images.image1;
          renderPreviews();
          resizeCanvases();
          renderEditor();
          if (uploadStatus) uploadStatus.textContent = 'Imported left image from JSON';
        };
        img.src = j.images.image1;
      }
      if (j.images && j.images.image2) {
        const img2 = new Image();
        img2.onload = () => {
          state.imgRight = img2;
          state.imgRightURL = j.images.image2;
          renderPreviews();
          resizeCanvases();
          renderEditor();
          if (uploadStatus) uploadStatus.textContent = 'Imported right image from JSON';
        };
        img2.src = j.images.image2;
      }
      if (Array.isArray(j.differences)) {
        state.diffs = j.differences.slice();
        renderBoxesList();
        renderEditor();
        if (uploadStatus) uploadStatus.textContent = `Imported ${state.diffs.length} box(es) from JSON`;
      }
    } catch (err) {
      alert('Invalid JSON file');
      console.error(err);
    }
    ev.target.value = '';
  });

  importBtn.addEventListener('click', () => importFile.click());

  clearBtn.addEventListener('click', () => {
    state.diffs = [];
    renderBoxesList();
    renderEditor();
  });

  // initial layout
  function fitPreviews() {
    // leftPreview and rightPreview are absolutely positioned inside previewWrap
    const wrap = document.getElementById('previewWrap');
    const rect = wrap.getBoundingClientRect();
    const pad = 12;
    const innerW = rect.width - pad * 2;
    const innerH = rect.height - pad * 2;
    const leftStyle = leftPreview.style;
    const rightStyle = rightPreview.style;
    leftStyle.left = pad + 'px';
    leftStyle.top = pad + 'px';
    leftStyle.width = (innerW * 0.48) + 'px';
    leftStyle.height = innerH + 'px';
    rightStyle.right = pad + 'px';
    rightStyle.top = pad + 'px';
    rightStyle.width = (innerW * 0.48) + 'px';
    rightStyle.height = innerH + 'px';
  }

  window.addEventListener('resize', () => {
    fitPreviews();
    resizeCanvases();
    renderEditor();
  });

  // initial run
  fitPreviews();
  renderPreviews();
  resizeCanvases();
  renderBoxesList();

})();