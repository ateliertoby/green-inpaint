function waitForCV() {
  return new Promise((resolve) => {
    if (typeof cv !== 'undefined' && cv.Mat) { resolve(); return; }
    const check = setInterval(() => {
      if (typeof cv !== 'undefined' && cv.Mat) { clearInterval(check); resolve(); }
    }, 100);
  });
}

export async function inpaintMask(originalImageData, maskImageData, width, height) {
  await waitForCV();

  const original = cv.matFromImageData(originalImageData);
  const maskRgba = cv.matFromImageData(maskImageData);

  const channels = new cv.MatVector();
  cv.split(maskRgba, channels);
  const mask = channels.get(0);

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
  [original, maskRgba, mask, kernel, dilated, origRgb, result, resultRgba].forEach(m => m.delete());

  return output;
}
