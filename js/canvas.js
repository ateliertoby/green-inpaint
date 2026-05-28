export class CanvasEditor {
  constructor(imageCanvas, drawCanvas, container) {
    this.imageCanvas = imageCanvas;
    this.imageCtx = imageCanvas.getContext('2d');
    this.drawCanvas = drawCanvas;
    this.drawCtx = drawCanvas.getContext('2d');
    this.container = container;

    this.brushSize = 20;
    this.erasing = false;
    this.drawing = false;
    this.strokes = [];
    this.originalImage = null;

    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPinching = false;
    this.lastPinchDist = 0;
    this.lastPinchCenter = null;

    this._bindEvents();
  }

  loadImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.originalImage = img;
        const maxW = this.container.clientWidth;
        const maxH = this.container.clientHeight;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);

        this.imageCanvas.width = w;
        this.imageCanvas.height = h;
        this.drawCanvas.width = w;
        this.drawCanvas.height = h;

        this.imageCtx.drawImage(img, 0, 0, w, h);
        this.drawCtx.clearRect(0, 0, w, h);
        this.strokes = [];
        this.resetZoom();
        resolve({ w, h });
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  setBrushSize(size) { this.brushSize = size; }
  setEraser(on) { this.erasing = on; }

  undo() {
    if (this.strokes.length === 0) return;
    this.strokes.pop();
    this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
    if (this.strokes.length > 0) {
      this.drawCtx.putImageData(this.strokes[this.strokes.length - 1], 0, 0);
    }
  }

  getImageData() {
    const w = this.imageCanvas.width;
    const h = this.imageCanvas.height;
    return this.imageCtx.getImageData(0, 0, w, h);
  }

  getDrawMask() {
    const w = this.drawCanvas.width;
    const h = this.drawCanvas.height;
    return this.drawCtx.getImageData(0, 0, w, h);
  }

  clear() {
    this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
    this.strokes = [];
  }

  resetZoom() {
    this.scale = 1;
    this.panX = 0;
    this.panY = 0;
    this._applyTransform();
  }

  _applyTransform() {
    const t = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
    this.imageCanvas.style.transformOrigin = '0 0';
    this.drawCanvas.style.transformOrigin = '0 0';
    this.imageCanvas.style.transform = t;
    this.drawCanvas.style.transform = t;
  }

  _pinchDist(t0, t1) {
    const dx = t1.clientX - t0.clientX;
    const dy = t1.clientY - t0.clientY;
    return Math.hypot(dx, dy);
  }

  _pinchCenter(t0, t1) {
    return {
      x: (t0.clientX + t1.clientX) / 2,
      y: (t0.clientY + t1.clientY) / 2
    };
  }

  _bindEvents() {
    const c = this.drawCanvas;

    c.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches.length >= 2) {
        if (this.drawing) {
          this.drawing = false;
          this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
          if (this.strokes.length > 0) {
            this.drawCtx.putImageData(this.strokes[this.strokes.length - 1], 0, 0);
          }
        }
        this.isPinching = true;
        this.lastPinchDist = this._pinchDist(e.touches[0], e.touches[1]);
        this.lastPinchCenter = this._pinchCenter(e.touches[0], e.touches[1]);
      } else if (e.touches.length === 1 && !this.isPinching) {
        this._startStroke(e.touches[0]);
      }
    }, { passive: false });

    c.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (e.touches.length >= 2 && this.isPinching) {
        const dist = this._pinchDist(e.touches[0], e.touches[1]);
        const center = this._pinchCenter(e.touches[0], e.touches[1]);
        const ratio = dist / this.lastPinchDist;
        const newScale = Math.min(Math.max(this.scale * ratio, 0.5), 8);

        const containerRect = this.container.getBoundingClientRect();
        const cx = center.x - containerRect.left;
        const cy = center.y - containerRect.top;

        this.panX = cx - (cx - this.panX) * (newScale / this.scale);
        this.panY = cy - (cy - this.panY) * (newScale / this.scale);

        const dx = center.x - this.lastPinchCenter.x;
        const dy = center.y - this.lastPinchCenter.y;
        this.panX += dx;
        this.panY += dy;

        this.scale = newScale;
        this.lastPinchDist = dist;
        this.lastPinchCenter = center;
        this._applyTransform();
      } else if (e.touches.length === 1 && this.drawing) {
        this._moveStroke(e.touches[0]);
      }
    }, { passive: false });

    c.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (this.isPinching) {
        if (e.touches.length < 2) { this.isPinching = false; }
      } else if (this.drawing) {
        this._endStroke();
      }
    }, { passive: false });

    // Mouse: scroll to zoom, drag to draw
    c.addEventListener('mousedown', (e) => this._startStroke(e));
    c.addEventListener('mousemove', (e) => { if (this.drawing) this._moveStroke(e); });
    c.addEventListener('mouseup', () => this._endStroke());
    c.addEventListener('mouseleave', () => { if (this.drawing) this._endStroke(); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const containerRect = this.container.getBoundingClientRect();
      const cx = e.clientX - containerRect.left;
      const cy = e.clientY - containerRect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const newScale = Math.min(Math.max(this.scale * factor, 0.5), 8);
      this.panX = cx - (cx - this.panX) * (newScale / this.scale);
      this.panY = cy - (cy - this.panY) * (newScale / this.scale);
      this.scale = newScale;
      this._applyTransform();
    }, { passive: false });
  }

  _getPos(e) {
    const rect = this.drawCanvas.getBoundingClientRect();
    const scaleX = this.drawCanvas.width / rect.width;
    const scaleY = this.drawCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  _startStroke(e) {
    this.drawing = true;
    this.lastPos = this._getPos(e);
    this._drawDot(this.lastPos);
  }

  _moveStroke(e) {
    if (!this.drawing) return;
    const pos = this._getPos(e);
    this._drawLine(this.lastPos, pos);
    this.lastPos = pos;
  }

  _endStroke() {
    if (!this.drawing) return;
    this.drawing = false;
    this.strokes.push(this.drawCtx.getImageData(0, 0, this.drawCanvas.width, this.drawCanvas.height));
  }

  _drawDot(pos) {
    const ctx = this.drawCtx;
    ctx.beginPath();
    if (this.erasing) {
      ctx.globalCompositeOperation = 'destination-out';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#00FF00';
    }
    ctx.arc(pos.x, pos.y, this.brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  _drawLine(from, to) {
    const ctx = this.drawCtx;
    ctx.beginPath();
    if (this.erasing) {
      ctx.globalCompositeOperation = 'destination-out';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#00FF00';
    }
    ctx.lineWidth = this.brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
}
