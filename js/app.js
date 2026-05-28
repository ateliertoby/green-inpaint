import { CanvasEditor } from './canvas.js';
import { inpaintGreen } from './process.js';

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

// Pick photo
document.getElementById('file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  showScreen('draw');
  await editor.loadImage(file);
});

// Brush size
document.getElementById('brush-size').addEventListener('input', (e) => {
  editor.setBrushSize(Number(e.target.value));
});

// Eraser toggle
const eraserBtn = document.getElementById('btn-eraser');
eraserBtn.addEventListener('click', () => {
  const on = !eraserBtn.classList.contains('active');
  eraserBtn.classList.toggle('active', on);
  editor.setEraser(on);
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

// Process
document.getElementById('btn-process').addEventListener('click', async () => {
  loading.classList.remove('hidden');
  try {
    const composite = editor.getComposite();
    const original = editor.getImageOnly();
    const w = editor.imageCanvas.width;
    const h = editor.imageCanvas.height;

    // Run in next frame to let loading overlay render
    await new Promise(r => requestAnimationFrame(r));
    const result = await inpaintGreen(composite, original, w, h);

    resultCanvas.width = w;
    resultCanvas.height = h;
    resultCanvas.getContext('2d').putImageData(result, 0, 0);
    showScreen('result');
  } catch (err) {
    alert('Processing failed: ' + err.message);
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

// Mark again — go back to draw screen with marks cleared
document.getElementById('btn-retry').addEventListener('click', () => {
  editor.clear();
  showScreen('draw');
});

// Back from result
document.getElementById('btn-back-result').addEventListener('click', () => {
  showScreen('draw');
});
