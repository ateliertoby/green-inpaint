export class CanvasEditor {
  constructor(imageCanvas, drawCanvas, container) {
    this.imageCanvas = imageCanvas;
    this.imageCtx = imageCanvas.getContext('2d');
    this.drawCanvas = drawCanvas;
    this.drawCtx = drawCanvas.getContext('2d');
    this.container = container;

    this.fullImage = null;
    this.fullWidth = 0;
    this.fullHeight = 0;
    this.displayScale = 1;

    this.rects = [];
    this.currentRect = null;
    this.rectStart = null;
    this.dragging = false;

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
        this.fullImage = img;
        this.fullWidth = img.width;
        this.fullHeight = img.height;

        const maxW = this.container.clientWidth;
        const maxH = this.container.clientHeight;
        this.displayScale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.round(img.width * this.displayScale);
        const h = Math.round(img.height * this.displayScale);

        this.imageCanvas.width = w;
        this.imageCanvas.height = h;
        this.drawCanvas.width = w;
        this.drawCanvas.height = h;

        this.imageCtx.drawImage(img, 0, 0, w, h);
        this.rects = [];
        this.currentRect = null;
        this.resetZoom();
        resolve({ w, h });
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  undo() {
    if (this.rects.length === 0) return;
    this.rects.pop();
    this._redrawOverlay();
  }

  clear() {
    this.rects = [];
    this.currentRect = null;
    this._redrawOverlay();
  }

  getFullResImageData() {
    const c = document.createElement('canvas');
    c.width = this.fullWidth;
    c.height = this.fullHeight;
    c.getContext('2d').drawImage(this.fullImage, 0, 0);
    return c.getContext('2d').getImageData(0, 0, this.fullWidth, this.fullHeight);
  }

  getFullResMask() {
    const c = document.createElement('canvas');
    c.width = this.fullWidth;
    c.height = this.fullHeight;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.fullWidth, this.fullHeight);
    ctx.fillStyle = '#FFF';
    for (const r of this.rects) {
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    return ctx.getImageData(0, 0, this.fullWidth, this.fullHeight);
  }

  getFullResDimensions() {
    return { w: this.fullWidth, h: this.fullHeight };
  }

  _redrawOverlay() {
    const ctx = this.drawCtx;
    const s = this.displayScale;
    ctx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);

    ctx.fillStyle = 'rgba(0, 255, 0, 0.45)';
    ctx.strokeStyle = '#00FF00';
    ctx.lineWidth = 2;
    for (const r of this.rects) {
      ctx.fillRect(r.x * s, r.y * s, r.w * s, r.h * s);
      ctx.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s);
    }

    if (this.currentRect) {
      ctx.fillStyle = 'rgba(0, 255, 0, 0.25)';
      ctx.strokeStyle = '#00FF00';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      const r = this.currentRect;
      ctx.fillRect(r.x * s, r.y * s, r.w * s, r.h * s);
      ctx.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s);
      ctx.setLineDash([]);
    }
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
    return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
  }

  _pinchCenter(t0, t1) {
    return {
      x: (t0.clientX + t1.clientX) / 2,
      y: (t0.clientY + t1.clientY) / 2
    };
  }

  _toFullResCoords(e) {
    const rect = this.drawCanvas.getBoundingClientRect();
    const canvasX = (e.clientX - rect.left) * (this.drawCanvas.width / rect.width);
    const canvasY = (e.clientY - rect.top) * (this.drawCanvas.height / rect.height);
    return {
      x: canvasX / this.displayScale,
      y: canvasY / this.displayScale
    };
  }

  _startRect(e) {
    this.dragging = true;
    this.rectStart = this._toFullResCoords(e);
    this.currentRect = { x: this.rectStart.x, y: this.rectStart.y, w: 0, h: 0 };
  }

  _updateRect(e) {
    if (!this.dragging || !this.rectStart) return;
    const pos = this._toFullResCoords(e);
    this.currentRect = {
      x: Math.min(this.rectStart.x, pos.x),
      y: Math.min(this.rectStart.y, pos.y),
      w: Math.abs(pos.x - this.rectStart.x),
      h: Math.abs(pos.y - this.rectStart.y)
    };
    this._redrawOverlay();
  }

  _endRect() {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.currentRect && this.currentRect.w > 2 && this.currentRect.h > 2) {
      this.rects.push({
        x: Math.round(this.currentRect.x),
        y: Math.round(this.currentRect.y),
        w: Math.round(this.currentRect.w),
        h: Math.round(this.currentRect.h)
      });
    }
    this.currentRect = null;
    this._redrawOverlay();
  }

  _cancelRect() {
    this.dragging = false;
    this.currentRect = null;
    this._redrawOverlay();
  }

  _bindEvents() {
    const c = this.drawCanvas;

    c.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches.length >= 2) {
        if (this.dragging) this._cancelRect();
        this.isPinching = true;
        this.lastPinchDist = this._pinchDist(e.touches[0], e.touches[1]);
        this.lastPinchCenter = this._pinchCenter(e.touches[0], e.touches[1]);
      } else if (e.touches.length === 1 && !this.isPinching) {
        this._startRect(e.touches[0]);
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
      } else if (e.touches.length === 1 && this.dragging) {
        this._updateRect(e.touches[0]);
      }
    }, { passive: false });

    c.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (this.isPinching) {
        if (e.touches.length < 2) this.isPinching = false;
      } else if (this.dragging) {
        this._endRect();
      }
    }, { passive: false });

    c.addEventListener('mousedown', (e) => this._startRect(e));
    c.addEventListener('mousemove', (e) => { if (this.dragging) this._updateRect(e); });
    c.addEventListener('mouseup', () => this._endRect());
    c.addEventListener('mouseleave', () => { if (this.dragging) this._endRect(); });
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
}
