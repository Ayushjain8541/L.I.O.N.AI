"use client";

import { ImageIcon, LockKeyhole } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CompanionHeader, type Language } from "@/components/companion-header";
import { Button } from "@/components/ui/button";
import { copy as recovery } from "../recovery/copy";
import { CheckResult } from "./check-result";
import { copy } from "./copy";
import { readScreenshot, type ScreenshotError } from "./screenshot";
import { messageStatus, readSubmission, type Submission } from "./submission";

export function Checker() {
  // Server-rendered controls must not accept input until their handlers are attached.
  const [ready, setReady] = useState(false);
  const [language, setLanguage] = useState<Language>("en");
  const text = copy[language];
  const [status, setStatus] = useState<ReturnType<typeof messageStatus>>("empty");
  const [submission, setSubmission] = useState<Submission>();
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState<"reading" | ScreenshotError>();
  const reader = useRef<AbortController | null>(null);
  const scanError = useRef<HTMLParagraphElement>(null);

  function check(text: string) {
    if (messageStatus(text) !== "ready") return;
    setSubmission(readSubmission(text));
    clearInput();
  }

  async function checkScreenshot(file: File) {
    const controller = new AbortController();
    reader.current = controller;
    setScan("reading");
    const result = await readScreenshot(file, controller.signal);
    if (controller.signal.aborted) return;
    reader.current = null;
    if ("error" in result || messageStatus(result.text) !== "ready") {
      setScan("error" in result ? result.error : "unclear");
      requestAnimationFrame(() => scanError.current?.focus());
      return;
    }
    setScan(undefined);
    check(result.text);
  }

  function stopReading() {
    reader.current?.abort();
    reader.current = null;
    setScan(undefined);
  }

  function clearInput() {
    if (input.current) input.current.value = "";
    setStatus("empty");
  }

  useEffect(() => {
    if (/^zh(?:-|$)/i.test(navigator.language)) setLanguage("zh-Hans");
    setReady(true);
    function clear() {
      stopReading();
      clearInput();
      setSubmission(undefined);
    }
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      reader.current?.abort();
    };
  }, []);

  useEffect(() => { document.title = `${text.heading} | L.I.O.N.`; }, [text]);

  function startOver() {
    stopReading();
    setSubmission(undefined);
    requestAnimationFrame(() => input.current?.focus());
  }

  return (
    <>
      <CompanionHeader language={language} onChange={setLanguage} />
      <main className="mx-auto max-w-2xl px-5 pt-3 pb-12 sm:pt-8">
        <a
          href={`/recovery#${language}`}
          className="mb-3 flex min-h-12 w-fit items-center gap-3 font-semibold underline underline-offset-4 hover:text-primary"
        >
          <span className="h-1 w-8 rounded bg-amber-500" />
          {recovery[language].entry}
        </a>
        {submission ? (
          <CheckResult language={language} submission={submission} onClear={startOver} />
        ) : scan === "reading" ? (
          <>
            <h1 className="text-3xl font-bold"><span role="status">{text.reading}</span></h1>
            <Button autoFocus className="mt-4 w-full" variant="outline" onClick={startOver}>
              {text.cancel}
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance">
              <label htmlFor="message">{text.heading}</label>
            </h1>
            <p id="privacy" className="mt-3 flex items-start gap-2 text-muted">
              <LockKeyhole aria-hidden size={20} className="mt-1 shrink-0" />
              <span>{`${text.privacy} ${text.caution}`}</span>
            </p>
            {scan && (
              <p ref={scanError} tabIndex={-1} className="mt-3 font-semibold text-amber-900" role="alert">
                {text[scan]}
              </p>
            )}
            <textarea
              id="message" ref={input} rows={5} disabled={!ready}
              aria-describedby={status === "tooLong" ? "length-error privacy" : "privacy"}
              aria-invalid={status === "tooLong"} translate="no"
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
              onInput={event => {
                setScan(undefined);
                setStatus(messageStatus(event.currentTarget.value));
              }}
              className="mt-6 block w-full rounded-xl border border-muted bg-white p-4 text-xl placeholder:text-muted"
              placeholder={text.paste}
            />
            {status === "tooLong" && (
              <p role="alert" id="length-error" className="mt-2 font-semibold text-amber-900">{text.tooLong}</p>
            )}
            <Button
              className="mt-4 min-h-16 w-full text-xl disabled:opacity-80"
              disabled={status !== "ready"}
              onClick={() => check(input.current?.value ?? "")}
            >
              {text.ask}
            </Button>
            {status === "empty" ? (
              <>
                <input
                  type="file" accept="image/png,image/jpeg,image/webp" hidden ref={picker}
                  onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void checkScreenshot(file);
                  }}
                />
                <Button className="mt-3 w-full" variant="outline" disabled={!ready} onClick={() => picker.current?.click()}>
                  <ImageIcon aria-hidden /> {text.screenshot}
                </Button>
              </>
            ) : (
              <Button className="mt-2 w-full" variant="ghost" onClick={() => { clearInput(); input.current?.focus(); }}>
                {text.clear}
              </Button>
            )}
          </>
        )}
      </main>
    </>
  );
}
