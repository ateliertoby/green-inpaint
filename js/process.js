function waitForCV() {
  return new Promise((resolve) => {
    if (typeof cv !== 'undefined' && cv.Mat) { resolve(); return; }
    const check = setInterval(() => {
      if (typeof cv !== 'undefined' && cv.Mat) { clearInterval(check); resolve(); }
    }, 100);
  });
}

export async function inpaintGreen(compositeImageData, originalImageData, width, height) {
  await waitForCV();

  const src = cv.matFromImageData(compositeImageData);
  const original = cv.matFromImageData(originalImageData);

  // Convert composite to HSV to detect green marks
  const hsv = new cv.Mat();
  cv.cvtColor(src, hsv, cv.COLOR_RGBA2RGB);
  const hsvConverted = new cv.Mat();
  cv.cvtColor(hsv, hsvConverted, cv.COLOR_RGB2HSV);

  // Green mask
  const lower = new cv.Mat(hsvConverted.rows, hsvConverted.cols, hsvConverted.type(), [35, 50, 50, 0]);
  const upper = new cv.Mat(hsvConverted.rows, hsvConverted.cols, hsvConverted.type(), [80, 255, 255, 255]);
  const mask = new cv.Mat();
  cv.inRange(hsvConverted, lower, upper, mask);

  // Dilate mask
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const dilated = new cv.Mat();
  cv.dilate(mask, dilated, kernel, new cv.Point(-1, -1), 1);

  // Inpaint on the original image (not the composite with green marks)
  const origRgb = new cv.Mat();
  cv.cvtColor(original, origRgb, cv.COLOR_RGBA2RGB);
  const result = new cv.Mat();
  cv.inpaint(origRgb, dilated, result, 5, cv.INPAINT_TELEA);

  // Convert back to RGBA for canvas
  const resultRgba = new cv.Mat();
  cv.cvtColor(result, resultRgba, cv.COLOR_RGB2RGBA);

  const output = new ImageData(
    new Uint8ClampedArray(resultRgba.data),
    width,
    height
  );

  // Cleanup
  [src, original, hsv, hsvConverted, lower, upper, mask, kernel, dilated, origRgb, result, resultRgba].forEach(m => m.delete());

  return output;
}
