import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename } from "node:path";

// Ship only the LSTM engine and compact language data, on the app's origin.
const require = createRequire(import.meta.url);
const output = new URL("../public/ocr/vendor/", import.meta.url);
mkdirSync(output, { recursive: true });
for (const file of [
  "tesseract.js-core/LICENSE",
  "tesseract.js-core/tesseract-core-simd-lstm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz",
]) {
  copyFileSync(require.resolve(file), new URL(basename(file), output));
}
