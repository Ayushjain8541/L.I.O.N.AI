import { ChevronDown, ExternalLink, Phone } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useEffect, useState, type MouseEvent } from "react";
import { bankDirectory, contactsCurrent, hotlines, reviewExpires, sources } from "./singapore";
import { OfficialLink, ReviewDate } from "./follow-up";
import type { Copy } from "./copy";

export function Contacts({ text, step }: { text: Copy; step: "bank" | "device" | "unsure" }) {
  const helpline = step === "unsure";
  const source = helpline ? sources.helpline : bankDirectory;
  const label = helpline ? text.helpline : text.directory;
  const [current, setCurrent] = useState(contactsCurrent);
  useEffect(() => {
    let timer: number;
    function refresh() {
      clearTimeout(timer);
      const valid = contactsCurrent();
      setCurrent(valid);
      if (valid) timer = window.setTimeout(refresh, Math.min(86_400_000, reviewExpires - Date.now()));
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  function checkDial(event: MouseEvent) {
    if (contactsCurrent()) return;
    event.preventDefault();
    setCurrent(false);
  }
  if (!current) {
    return (
      <>
        <p className="mt-4">{text.unavailable}</p>
        <Button asChild className="mt-6 w-full">
          <a href={source} rel="noreferrer">{label} <ExternalLink aria-hidden /></a>
        </Button>
      </>
    );
  }

  return (
    <>
      {helpline ? (
        <Button asChild className="mt-6 min-h-16 w-full text-xl">
          <a href="tel:1799" onClick={checkDial}><Phone aria-hidden /> {text.call} 1799</a>
        </Button>
      ) : (
        <details className="group mt-6">
          <summary className={buttonVariants({ className: "w-full min-h-16 text-xl" })}>
            <Phone aria-hidden /> {text.showNumbers}
            <ChevronDown aria-hidden className="group-open:rotate-180" />
          </summary>
          <p className="mt-5 font-semibold">{text.domestic}</p>
          <ul className="mt-2 divide-y divide-border">
            {hotlines.map(([name, number]) => (
              <li key={name}>
                {step === "device" ? (
                  <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-3 font-semibold">
                    {name} <span>{number}</span>
                  </div>
                ) : (
                  <a
                    onClick={checkDial}
                    href={`tel:${number.replaceAll(" ", "")}`}
                    className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-3 font-semibold hover:bg-accent"
                  >
                    {name}
                    <span className="inline-flex items-center gap-2 text-primary underline underline-offset-4">
                      <Phone size={18} aria-hidden /> {number}
                    </span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 text-base text-muted">
        <OfficialLink href={source}>{label}</OfficialLink>
        <ReviewDate text={text} />
      </div>
    </>
  );
}
