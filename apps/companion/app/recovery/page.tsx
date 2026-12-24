import type { Metadata } from "next";
import { copy } from "./copy";
import { OfficialLink } from "./follow-up";
import { Recovery } from "./recovery";
import { bankDirectory, sources } from "./singapore";

export const metadata: Metadata = {
  title: copy.en.title,
  referrer: "no-referrer",
  formatDetection: { telephone: false },
};

export default function RecoveryPage() {
  return (
    <>
      <div className="@container/companion [@media(scripting:none)]:hidden">
        <Recovery />
      </div>
      <noscript>
        <main className="mx-auto max-w-2xl space-y-8 p-5">
          {(["en", "zh-Hans"] as const).map((lang) => {
            const text = copy[lang];
            return (
              <section key={lang} lang={lang}>
                <h1 className="mb-3 text-3xl font-bold">{text.headings.bank}</h1>
                <p>{text.instructions.bank}</p>
                <p><OfficialLink href={bankDirectory}>{text.directory}</OfficialLink></p>
                <p>{text.inPerson}</p>
                <p><OfficialLink href={sources.police}>{text.online}</OfficialLink></p>
              </section>
            );
          })}
        </main>
      </noscript>
    </>
  );
}
