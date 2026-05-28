function waitForCV() {
  return new Promise((resolve) => {
    if (typeof cv !== 'undefined' && cv.Mat) { resolve(); return; }
    const check = setInterval(() => {
      if (typeof cv !== 'undefined' && cv.Mat) { clearInterval(check); resolve(); }
    }, 100);
  });
}

export async function inpaintMask(originalImageData, drawMaskData, width, height) {
  await waitForCV();

  const original = cv.matFromImageData(originalImageData);
  const drawLayer = cv.matFromImageData(drawMaskData);

  const channels = new cv.MatVector();
  cv.split(drawLayer, channels);
  const alphaMask = channels.get(3);

  const mask = new cv.Mat();
  cv.threshold(alphaMask, mask, 0, 255, cv.THRESH_BINARY);

  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const dilated = new cv.Mat();
  cv.dilate(mask, dilated, kernel, new cv.Point(-1, -1), 1);

  const origRgb = new cv.Mat();
  cv.cvtColor(original, origRgb, cv.COLOR_RGBA2RGB);
  const result = new cv.Mat();
  cv.inpaint(origRgb, dilated, result, 5, cv.INPAINT_TELEA);

  const resultRgba = new cv.Mat();
  cv.cvtColor(result, resultRgba, cv.COLOR_RGB2RGBA);

  const output = new ImageData(
    new Uint8ClampedArray(resultRgba.data),
    width,
    height
  );

  channels.delete();
  [original, drawLayer, alphaMask, mask, kernel, dilated, origRgb, result, resultRgba].forEach(m => m.delete());

  return output;
}
