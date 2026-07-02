# Green Inpaint

Draw a rectangle over anything in a photo and it disappears, inpainted from the surrounding pixels — entirely on your phone, no upload.

Live at [green-inpaint.ateliertoby.com](https://green-inpaint.ateliertoby.com).

## Why this exists

Mall parking-rebate systems OCR your receipt photo and routinely misread it — stray characters next to the date break the parse, so masking the irrelevant text is the difference between an automatic rebate and doing it by hand. It also hides details that shouldn't be shared. iOS Photos' Clean Up leaves black smudges and takes too many steps; this does the job in seconds.

## How it works

OpenCV.js runs Telea inpainting client-side on the full-resolution image. The engine is vendored (~10 MB) and served same-origin; after first load the PWA works offline. No server, no account, no build step.

## Run locally

Any static server (the service worker needs HTTP, not `file://`):

```
python3 -m http.server 8000
```

## Deploy

```
vercel --prod
```

## Usage

1. Choose photo
2. Drag rectangles over what should disappear — pinch to zoom for precision, Undo to remove the last box
3. Process, then Save (share sheet on mobile, download on desktop)

## License

MIT. The vendored OpenCV.js build is Apache-2.0 — see [js/vendor/OPENCV-LICENSE](js/vendor/OPENCV-LICENSE).
