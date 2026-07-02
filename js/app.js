import { CanvasEditor } from './canvas.js';
import { inpaintMask } from './process.js';

const screens = {
  pick: document.getElementById('screen-pick'),
  draw: document.getElementById('screen-draw'),
  result: document.getElementById('screen-result'),
};

function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

const editor = new CanvasEditor(
  document.getElementById('canvas-image'),
  document.getElementById('canvas-draw'),
  document.getElementById('canvas-container')
);

const resultCanvas = document.getElementById('canvas-result');
const loading = document.getElementById('loading-overlay');

// OpenCV engine lifecycle: vendored script injected here so load failures
// are observable — button stays gated until cv is actually usable.
const processBtn = document.getElementById('btn-process');
let engineState = 'loading'; // 'loading' | 'ready' | 'error'

function setEngineUI() {
  if (engineState === 'ready') {
    processBtn.disabled = false;
    processBtn.textContent = 'Process';
    processBtn.classList.remove('error');
  } else if (engineState === 'error') {
    processBtn.disabled = false;
    processBtn.textContent = 'Engine failed — Retry';
    processBtn.classList.add('error');
  } else {
    processBtn.disabled = true;
    processBtn.textContent = 'Loading engine…';
    processBtn.classList.remove('error');
  }
}

function watchEngine() {
  let loadedAt = null;
  const check = setInterval(() => {
    if (typeof cv !== 'undefined' && cv.Mat) {
      clearInterval(check);
      engineState = 'ready';
    } else if (window.cvLoadError) {
      clearInterval(check);
      engineState = 'error';
    } else if (window.cvReady) {
      // script executed but WASM runtime never initialised
      if (loadedAt === null) loadedAt = Date.now();
      else if (Date.now() - loadedAt > 20000) {
        clearInterval(check);
        engineState = 'error';
      }
    }
    setEngineUI();
  }, 200);
  setEngineUI();
}

function loadEngine() {
  window.cvReady = false;
  window.cvLoadError = false;
  const old = document.getElementById('opencv-script');
  if (old) old.remove();
  const s = document.createElement('script');
  s.id = 'opencv-script';
  s.async = true;
  s.src = 'js/vendor/opencv-4.9.0.js';
  s.onload = () => { window.cvReady = true; };
  s.onerror = () => { window.cvLoadError = true; };
  document.head.appendChild(s);
  engineState = 'loading';
  watchEngine();
}

loadEngine();

// Pick photo
document.getElementById('file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  showScreen('draw');
  await editor.loadImage(file);
});

// Undo
document.getElementById('btn-undo').addEventListener('click', () => editor.undo());

// Reset zoom
document.getElementById('btn-reset-zoom').addEventListener('click', () => editor.resetZoom());

// Back to pick
document.getElementById('btn-back').addEventListener('click', () => {
  editor.clear();
  document.getElementById('file-input').value = '';
  showScreen('pick');
});

// Process at full resolution
processBtn.addEventListener('click', async () => {
  if (engineState === 'error') { loadEngine(); return; }
  if (engineState !== 'ready') return;
  loading.classList.remove('hidden');
  try {
    const { w, h } = editor.getFullResDimensions();
    const original = editor.getFullResImageData();
    const mask = editor.getFullResMask();

    await new Promise(r => requestAnimationFrame(r));
    const result = await inpaintMask(original, mask, w, h);

    resultCanvas.width = w;
    resultCanvas.height = h;
    resultCanvas.getContext('2d').putImageData(result, 0, 0);
    showScreen('result');
  } catch (err) {
    // cv WASM aborts can throw numbers/strings, not Error objects
    alert('Processing failed: ' + ((err && err.message) ? err.message : String(err)));
  } finally {
    loading.classList.add('hidden');
  }
});

// Save
document.getElementById('btn-save').addEventListener('click', async () => {
  resultCanvas.toBlob(async (blob) => {
    const file = new File([blob], 'inpainted.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if (e.name !== 'AbortError') downloadBlob(blob);
      }
    } else {
      downloadBlob(blob);
    }
  }, 'image/png');
});

function downloadBlob(blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'inpainted.png';
  a.click();
  URL.revokeObjectURL(a.href);
}

// Mark again
document.getElementById('btn-retry').addEventListener('click', () => {
  editor.clear();
  showScreen('draw');
});

// Back from result
document.getElementById('btn-back-result').addEventListener('click', () => {
  showScreen('draw');
});
