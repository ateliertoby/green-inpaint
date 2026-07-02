# Architecture

## Constraints

Phone-first, zero backend, full-resolution output. A cloud inpainting API would add cost, latency, and privacy exposure without better results — receipts are flat paper textures, which classical inpainting handles well. Everything therefore runs in the browser.

## Data flow

| File | Role |
|---|---|
| `js/app.js` | Screen switching, engine lifecycle, process orchestration |
| `js/canvas.js` | `CanvasEditor` — display canvases, rectangle drawing, pinch-zoom/pan |
| `js/process.js` | `inpaintMask()` — the OpenCV pipeline |
| `js/vendor/opencv-4.9.0.js` | Vendored OpenCV.js build |
| `sw.js` | Offline caching |

1. The photo renders into a display-fitted canvas pair (image below, drawing overlay above). Rectangles are stored in full-resolution coordinates and drawn scaled.
2. On Process, the original image and the mask (white rectangles on black) are re-rendered at full resolution into offscreen canvases and handed to OpenCV as `ImageData`.
3. Pipeline: mask → single channel → 3 px ellipse dilation (catches antialiased edges) → `cv.inpaint` with `INPAINT_TELEA`, radius 5 → result canvas.

## Decisions

**Rectangles, not a brush.** v1 painted green strokes. Fuzzy edges made coverage unverifiable and uneven pixels left residue after inpainting. Rectangles have exact boundaries — and match how you mask lines of text on a receipt.

**The overlay is the mask.** v1 recovered the mask by HSV-thresholding green pixels out of the composited image; antialiasing made that unreliable. Now the overlay canvas itself is the mask — anything with painted alpha counts. No colour detection.

**Edit at display scale, process at full resolution.** Editing uses a fitted canvas for responsiveness; coordinates live in image space, so processing touches the original pixels. Precision comes from pinch-zoom (a CSS transform — the canvas backing store never changes), not from a bigger canvas. Known limit: iOS Safari caps canvas area around 16.7M px, so photos beyond ~16 MP would break the full-resolution path; typical 12 MP phone photos fit.

**Vendored engine.** The engine originally loaded from docs.opencv.org at runtime: 10 MB, slow, and mutable — the "pinned" 4.9.0 URL's content changed upstream in June 2026 — with a silent failure mode that left the app spinning forever. Vendoring pins the exact bytes, serves them same-origin from the site's own CDN, and makes offline work actually hold.

**Engine lifecycle over global waits.** The Process button is gated on `cv.Mat` existing: `Loading engine…` → `Process`, or `Engine failed — Retry`, which re-injects the script tag. `waitForCV()` rejects on load error, 20 s after script-load without WASM init, and at a 60 s backstop — an unavailable engine surfaces as an error instead of an infinite spinner.

## Service worker

Single cache (`green-inpaint-v2`). The engine file is cache-first — it is 10 MB and its filename carries the version, so an engine upgrade changes the URL instead of fighting the cache. App files are network-first with cache fallback: deploys propagate on next open, and the app still opens offline.
