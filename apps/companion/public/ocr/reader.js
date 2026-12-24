// One dedicated worker per selection. All files written by Tesseract live
// in the worker's in-memory filesystem until the caller terminates it.
async function language(code) {
  const response = await fetch(`vendor/${code}.traineddata.gz`, {
    credentials: "omit", mode: "same-origin", redirect: "error",
  });
  if (!response.ok) throw new Error();
  const data = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(data).arrayBuffer());
}

// Familiar words can score highly even when blurred. Look for several
// distinct stroke edges in each word, independent of the surrounding UI.
function hasSharpEdges(ctx, { x0, y0, x1, y1 }) {
  const { data, width, height } = ctx.getImageData(x0 - 1, y0, x1 - x0 + 2, y1 - y0);
  let edges = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const i = (y * width + x) * 4;
      const contrast = Math.max(
        Math.abs(data[i] - data[i - 4]),
        Math.abs(data[i + 1] - data[i - 3]),
        Math.abs(data[i + 2] - data[i - 2]),
      );
      if (contrast >= 48 && ++edges >= 6) return true;
    }
  }
  return false;
}

async function read(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  // Bound the extra canvas and OCR allocations on a phone.
  if (bitmap.width * bitmap.height > 8_000_000 || Math.max(bitmap.width, bitmap.height) > 8192) {
    bitmap.close();
    return null;
  }
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await canvas.convertToBlob();

  importScripts("vendor/tesseract-core-simd-lstm.js");
  const [core, english, chinese] = await Promise.all([
    TesseractCore({ locateFile: name => `vendor/${name}`, print() {}, printErr() {} }),
    language("eng"), language("chi_sim"),
  ]);
  core.FS.writeFile("eng.traineddata", english);
  core.FS.writeFile("chi_sim.traineddata", chinese);
  const api = new core.TessBaseAPI();
  const OEM_LSTM_ONLY = 1;
  if (api.Init(null, "eng+chi_sim", OEM_LSTM_ONLY) !== 0) throw new Error();
  core.FS.writeFile("/input", new Uint8Array(await png.arrayBuffer()));
  if (api.SetImageFile() === 1 || api.Recognize(null) !== 0) throw new Error();
  // A high average can hide an unreadable word that changes the request.
  if (api.MeanTextConf() < 85) return null;
  const RIL_WORD = 3;
  const words = api.GetIterator();
  do {
    if (words.Confidence(RIL_WORD) < 60 || !hasSharpEdges(ctx, words.getBoundingBox(RIL_WORD))) return null;
  } while (words.Next(RIL_WORD));
  // Tesseract inserts spaces and wraps between Han characters.
  const text = api.GetUTF8Text().replace(/(\p{Script=Han})\s+(?=\p{Script=Han})/gu, "$1");
  return text.replace(/[^\p{L}]/gu, "").length >= 4 ? text : null;
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await read(data));
  } catch {
    // No exception details or input data cross this boundary on failure.
    self.postMessage(undefined);
  }
};
