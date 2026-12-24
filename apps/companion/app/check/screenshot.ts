export type ScreenshotError = "unsupported" | "unclear" | "readerOffline" | "readerUnavailable";

type Reading = { error: ScreenshotError } | { text: string };

export async function readScreenshot(file: File, signal: AbortSignal): Promise<Reading> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 12_000_000) {
    return { error: "unsupported" };
  }

  // Terminate even during a slow download or blocking WebAssembly call.
  let worker: Worker | undefined;
  let timeout: number | undefined;
  try {
    const reader = new Worker("/ocr/reader.js");
    worker = reader;
    return await new Promise<Reading>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(), { once: true });
      timeout = window.setTimeout(reject, 30_000);
      reader.onerror = event => {
        event.preventDefault();
        reject();
      };
      reader.onmessageerror = () => reject();
      reader.onmessage = ({ data }: MessageEvent<string | null | undefined>) => {
        if (data === undefined) reject();
        else if (typeof data === "string") resolve({ text: data });
        else resolve({ error: "unclear" });
      };
      reader.postMessage(file);
    });
  } catch {
    return { error: navigator.onLine ? "readerUnavailable" : "readerOffline" };
  } finally {
    clearTimeout(timeout);
    worker?.terminate();
  }
}
