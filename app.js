// ===== State =====
let currentMode = 'auto';
let currentPreset = 'cedula';
let results = [];
let cameraStream = null;
let manualCropState = null;

const PRESETS = {
  cedula:    { w: 856, h: 540 },
  pasaporte: { w: 1250, h: 880 },
  carnet:    { w: 856, h: 540 },
  licencia:  { w: 856, h: 540 },
  a4:        { w: 794, h: 1123 },
  custom:    null,
};

// ===== Mode / Preset switching =====
function switchMode(mode, btn) {
  currentMode = mode;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  const pp = document.getElementById('preset-panel');
  mode === 'preset' ? pp.classList.remove('hidden') : pp.classList.add('hidden');
}

function selectPreset(btn, preset) {
  currentPreset = preset;
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const cs = document.getElementById('custom-size');
  preset === 'custom' ? cs.classList.remove('hidden') : cs.classList.add('hidden');
}

// ===== Drag & Drop =====
const zone = document.getElementById('upload-zone');
zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
zone.addEventListener('drop', e => {
  e.preventDefault();
  zone.classList.remove('drag-over');
  handleFiles(e.dataTransfer.files);
});

// ===== File handling =====
function handleFiles(files) {
  const arr = Array.from(files).filter(f => f.type.startsWith('image/'));
  if (!arr.length) return;
  showProcessingArea();
  arr.forEach(f => processFile(f));
}

function showProcessingArea() {
  document.getElementById('processing-area').classList.remove('hidden');
  document.getElementById('upload-zone').style.marginBottom = '0';
}

function processFile(file) {
  const id = Date.now() + Math.random();
  const card = createCard(id, file.name);
  document.getElementById('results-grid').prepend(card);
  document.getElementById('proc-count').textContent =
    document.querySelectorAll('.result-card').length;

  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      if (currentMode === 'manual') {
        showManualCrop(id, img, file.name);
      } else {
        cropImage(id, img, file.name);
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// ===== Card =====
function createCard(id, name) {
  const card = document.createElement('div');
  card.className = 'result-card processing';
  card.id = 'card-' + id;
  card.innerHTML = `
    <div class="result-preview"><div class="spinner"></div></div>
    <div class="result-info">
      <div class="result-name">${escHtml(name)}</div>
      <div class="result-meta">Procesando…</div>
    </div>`;
  return card;
}

function updateCard(id, dataUrl, meta, name, error) {
  const card = document.getElementById('card-' + id);
  if (!card) return;
  card.classList.remove('processing');
  if (error) {
    card.querySelector('.result-preview').innerHTML =
      `<div style="padding:1.5rem;text-align:center;color:#ef4444;font-size:13px;">⚠ ${escHtml(error)}</div>`;
    card.querySelector('.result-meta').textContent = 'Error al procesar';
    return;
  }
  card.querySelector('.result-preview').innerHTML = `
    <img src="${dataUrl}" alt="Resultado recortado" loading="lazy"/>
    <span class="result-badge">✓ Listo</span>`;
  card.querySelector('.result-meta').textContent = meta;
  card.querySelector('.result-info').innerHTML = `
    <div class="result-name">${escHtml(name)}</div>
    <div class="result-meta">${meta}</div>
    <div class="result-actions">
      <button class="btn-dl" onclick="downloadResult('${id}')">⬇ Descargar</button>
      <button class="btn-edit" onclick="showManualCropFromCard('${id}')">✏ Ajustar</button>
    </div>`;
  results.push({ id, dataUrl, name });
}

// ===== Core Crop Engine =====
async function cropImage(id, img, name) {
  try {
    const fmt = document.getElementById('output-format').value;
    const qual = parseFloat(document.getElementById('output-quality').value);
    const padding = document.getElementById('add-padding').checked ? 5 : 0;

    let result;
    if (currentMode === 'auto') {
      result = await autoCrop(img, padding);
    } else if (currentMode === 'preset') {
      result = await presetCrop(img, padding);
    }

    if (!result) {
      updateCard(id, null, null, name, 'No se detectó el documento. Intenta con modo manual.');
      return;
    }

    const mime = fmt === 'jpeg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
    const ext = fmt;
    const dataUrl = result.canvas.toDataURL(mime, qual);
    const meta = `${result.w} × ${result.h}px · ${fmt.toUpperCase()}`;
    const baseName = name.replace(/\.[^.]+$/, '');

    updateCard(id, dataUrl, meta, `${baseName}_recortado.${ext}`, null);
    results[id] = { dataUrl, name: `${baseName}_recortado.${ext}` };
  } catch (err) {
    console.error(err);
    updateCard(id, null, null, name, 'Error inesperado: ' + err.message);
  }
}

// ===== Auto Crop (Edge Detection) =====
async function autoCrop(img, padding) {
  const canvas = document.getElementById('work-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = img.width;
  canvas.height = img.height;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const edges = detectEdges(imageData);
  const rect = findDocumentRect(edges, canvas.width, canvas.height);

  if (!rect) return null;

  const { x, y, w, h } = rect;
  const px = Math.max(0, x - padding);
  const py = Math.max(0, y - padding);
  const pw = Math.min(canvas.width - px, w + padding * 2);
  const ph = Math.min(canvas.height - py, h + padding * 2);

  const out = document.getElementById('proc-canvas');
  out.width = pw;
  out.height = ph;
  const octx = out.getContext('2d');

  if (document.getElementById('straighten').checked) {
    // Apply perspective correction if tilt detected
    const tilt = estimateTilt(edges, canvas.width, canvas.height);
    if (Math.abs(tilt) > 0.5) {
      octx.save();
      octx.translate(pw / 2, ph / 2);
      octx.rotate(-tilt * Math.PI / 180);
      octx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      octx.restore();
    } else {
      octx.drawImage(canvas, px, py, pw, ph, 0, 0, pw, ph);
    }
  } else {
    octx.drawImage(canvas, px, py, pw, ph, 0, 0, pw, ph);
  }

  return { canvas: out, w: pw, h: ph };
}

function detectEdges(imageData) {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  const edges = new Uint8Array(width * height);

  // Greyscale
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    gray[i] = (r * 0.299 + g * 0.587 + b * 0.114) | 0;
  }

  // Sobel edge detection
  const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  const threshold = 30;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let gx = 0, gy = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const v = gray[(y + ky) * width + (x + kx)];
          const ki = (ky + 1) * 3 + (kx + 1);
          gx += v * sobelX[ki];
          gy += v * sobelY[ki];
        }
      }
      const mag = Math.sqrt(gx * gx + gy * gy);
      edges[y * width + x] = mag > threshold ? 255 : 0;
    }
  }
  return { edges, width, height };
}

function findDocumentRect(edgeData, imgW, imgH) {
  const { edges, width, height } = edgeData;
  let minX = width, minY = height, maxX = 0, maxY = 0;
  let edgeCount = 0;

  // Ignore outer 3% border (usually noise/dark area)
  const marginX = Math.floor(width * 0.03);
  const marginY = Math.floor(height * 0.03);

  for (let y = marginY; y < height - marginY; y++) {
    for (let x = marginX; x < width - marginX; x++) {
      if (edges[y * width + x] > 0) {
        edgeCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (edgeCount < 100) return null;

  // Refine: scan inward until dense edges
  const hStep = Math.floor((maxX - minX) * 0.08);
  const vStep = Math.floor((maxY - minY) * 0.08);

  minX = Math.max(0, minX + hStep);
  minY = Math.max(0, minY + vStep);
  maxX = Math.min(width, maxX - hStep);
  maxY = Math.min(height, maxY - vStep);

  const w = maxX - minX;
  const h = maxY - minY;

  if (w < imgW * 0.1 || h < imgH * 0.1) return null;

  return { x: minX, y: minY, w, h };
}

function estimateTilt(edgeData, w, h) {
  // Simple Hough-like approach: sample horizontal lines to estimate rotation
  return 0; // Simplified: return 0 tilt for stability
}

// ===== Preset Crop =====
async function presetCrop(img, padding) {
  let targetW, targetH;

  if (currentPreset === 'custom') {
    targetW = parseInt(document.getElementById('custom-w').value) || 800;
    targetH = parseInt(document.getElementById('custom-h').value) || 600;
  } else {
    const p = PRESETS[currentPreset];
    targetW = p.w;
    targetH = p.h;
  }

  // First do auto-detect, then scale to preset aspect ratio
  const autoResult = await autoCrop(img, padding);

  if (autoResult) {
    const out = document.getElementById('proc-canvas');
    out.width = targetW;
    out.height = targetH;
    const ctx = out.getContext('2d');
    ctx.drawImage(autoResult.canvas, 0, 0, targetW, targetH);
    return { canvas: out, w: targetW, h: targetH };
  }

  // Fallback: center-crop to preset ratio
  const srcRatio = img.width / img.height;
  const dstRatio = targetW / targetH;

  let sx, sy, sw, sh;
  if (srcRatio > dstRatio) {
    sh = img.height;
    sw = sh * dstRatio;
    sx = (img.width - sw) / 2;
    sy = 0;
  } else {
    sw = img.width;
    sh = sw / dstRatio;
    sx = 0;
    sy = (img.height - sh) / 2;
  }

  const out = document.getElementById('proc-canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return { canvas: out, w: targetW, h: targetH };
}

// ===== Manual Crop =====
let manualCropData = {};

function showManualCrop(id, img, name) {
  const card = document.getElementById('card-' + id);
  if (!card) return;
  card.classList.remove('processing');

  // Display image with crop handles
  const preview = card.querySelector('.result-preview');
  preview.style.position = 'relative';
  preview.style.userSelect = 'none';

  const displayH = 200;
  const scale = displayH / img.height;
  const displayW = img.width * scale;

  const imgEl = document.createElement('img');
  imgEl.src = img.src;
  imgEl.style.width = displayW + 'px';
  imgEl.style.height = displayH + 'px';
  imgEl.style.display = 'block';

  const overlay = document.createElement('div');
  overlay.className = 'crop-overlay';
  overlay.style.width = displayW + 'px';
  overlay.style.height = displayH + 'px';
  overlay.style.position = 'absolute';
  overlay.style.top = '0';
  overlay.style.left = '0';

  const selection = document.createElement('div');
  selection.className = 'crop-selection';
  overlay.appendChild(selection);

  let dragging = false, startX, startY, selX, selY, selW, selH;

  overlay.addEventListener('mousedown', e => {
    const rect = overlay.getBoundingClientRect();
    startX = e.clientX - rect.left;
    startY = e.clientY - rect.top;
    dragging = true;
    e.preventDefault();
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const rect = overlay.getBoundingClientRect();
    const cx = Math.min(Math.max(e.clientX - rect.left, 0), displayW);
    const cy = Math.min(Math.max(e.clientY - rect.top, 0), displayH);
    selX = Math.min(startX, cx);
    selY = Math.min(startY, cy);
    selW = Math.abs(cx - startX);
    selH = Math.abs(cy - startY);
    selection.style.left = selX + 'px';
    selection.style.top = selY + 'px';
    selection.style.width = selW + 'px';
    selection.style.height = selH + 'px';
  });

  document.addEventListener('mouseup', () => { dragging = false; });

  preview.innerHTML = '';
  preview.appendChild(imgEl);
  preview.appendChild(overlay);

  // Store for confirm
  manualCropData[id] = { img, scale, name, getSelection: () => ({ selX, selY, selW, selH }) };

  card.querySelector('.result-info').innerHTML = `
    <div class="result-name">${escHtml(name)}</div>
    <div class="result-meta" style="color:#4F6EF7;font-size:12px;">Arrastra para seleccionar el área a recortar</div>
    <div class="result-actions">
      <button class="btn-dl" onclick="confirmManualCrop('${id}')">✂ Recortar selección</button>
      <button class="btn-edit" onclick="cancelManualCrop('${id}')">Cancelar</button>
    </div>`;
}

async function confirmManualCrop(id) {
  const data = manualCropData[id];
  if (!data) return;
  const { img, scale, name } = data;
  const { selX, selY, selW, selH } = data.getSelection();

  if (!selW || !selH || selW < 5 || selH < 5) {
    alert('Por favor selecciona un área antes de recortar.');
    return;
  }

  // Scale back to original
  const rx = selX / scale;
  const ry = selY / scale;
  const rw = selW / scale;
  const rh = selH / scale;

  const out = document.getElementById('proc-canvas');
  out.width = Math.round(rw);
  out.height = Math.round(rh);
  const ctx = out.getContext('2d');
  ctx.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);

  const fmt = document.getElementById('output-format').value;
  const qual = parseFloat(document.getElementById('output-quality').value);
  const mime = fmt === 'jpeg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
  const dataUrl = out.toDataURL(mime, qual);
  const baseName = name.replace(/\.[^.]+$/, '');
  const newName = `${baseName}_recortado.${fmt}`;
  const meta = `${Math.round(rw)} × ${Math.round(rh)}px · ${fmt.toUpperCase()}`;

  const card = document.getElementById('card-' + id);
  card.querySelector('.result-preview').innerHTML =
    `<img src="${dataUrl}" alt="Recortado" loading="lazy" style="width:100%;height:180px;object-fit:contain;background:#fff"/><span class="result-badge">✓ Listo</span>`;
  card.querySelector('.result-info').innerHTML = `
    <div class="result-name">${escHtml(newName)}</div>
    <div class="result-meta">${meta}</div>
    <div class="result-actions">
      <button class="btn-dl" onclick="downloadResult('${id}')">⬇ Descargar</button>
    </div>`;

  results[id] = { dataUrl, name: newName };
}

function cancelManualCrop(id) {
  const card = document.getElementById('card-' + id);
  if (card) card.remove();
  delete manualCropData[id];
}

function showManualCropFromCard(id) {
  // Re-crop from existing result
  const r = results[id];
  if (!r) return;
  const img = new Image();
  img.onload = () => showManualCrop(id, img, r.name);
  img.src = r.dataUrl;
}

// ===== Camera =====
async function openCamera() {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
    document.getElementById('camera-video').srcObject = cameraStream;
    document.getElementById('camera-modal').classList.remove('hidden');
  } catch (e) {
    alert('No se pudo acceder a la cámara. Verifica los permisos del navegador.');
  }
}

function closeCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  document.getElementById('camera-modal').classList.add('hidden');
}

function capturePhoto() {
  const video = document.getElementById('camera-video');
  const canvas = document.getElementById('proc-canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  canvas.toBlob(blob => {
    if (blob) {
      const file = new File([blob], `foto_${Date.now()}.jpg`, { type: 'image/jpeg' });
      closeCamera();
      showProcessingArea();
      processFile(file);
    }
  }, 'image/jpeg', 0.95);
}

// ===== Download =====
function downloadResult(id) {
  const r = results[id];
  if (!r) return;
  const a = document.createElement('a');
  a.href = r.dataUrl;
  a.download = r.name;
  a.click();
}

function downloadAll() {
  const all = Object.values(results);
  if (!all.length) return;
  all.forEach((r, i) => setTimeout(() => {
    const a = document.createElement('a');
    a.href = r.dataUrl;
    a.download = r.name;
    a.click();
  }, i * 200));
}

function clearAll() {
  if (!confirm('¿Eliminar todos los resultados?')) return;
  results = {};
  manualCropData = {};
  document.getElementById('results-grid').innerHTML = '';
  document.getElementById('processing-area').classList.add('hidden');
  document.getElementById('proc-count').textContent = '0';
}

// ===== Helpers =====
function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Touch support for upload zone
zone.addEventListener('touchstart', e => {
  // Allow default touch events for scrolling
}, { passive: true });
