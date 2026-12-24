import type { Metadata } from "next";
import { Checker } from "./check/checker";
import { copy } from "./check/copy";
import { copy as recovery } from "./recovery/copy";

export const metadata: Metadata = {
  title: `${copy.en.heading} | L.I.O.N.`,
  referrer: "no-referrer",
  formatDetection: { telephone: false, email: false, address: false },
};

export default function Home() {
  return (
    <>
      <div className="@container/companion [@media(scripting:none)]:hidden">
        <Checker />
      </div>
      <noscript>
        <main className="mx-auto max-w-2xl space-y-8 p-5">
          {(["en", "zh-Hans"] as const).map(lang => (
            <section key={lang} lang={lang}>
              <h1 className="mb-3 text-3xl font-bold">{copy[lang].unavailable}</h1>
              <a className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4" href="/recovery">
                {recovery[lang].entry}
              </a>
            </section>
          ))}
        </main>
      </noscript>
    </>
  );
}
