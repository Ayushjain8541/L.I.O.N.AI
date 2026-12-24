import { assessBenefit, type Assessment } from "@lion/truthguard";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Language } from "@/components/companion-header";
import { Button } from "@/components/ui/button";
import { copy as recovery } from "../recovery/copy";
import { OfficialLink } from "../recovery/follow-up";
import { sources } from "../recovery/singapore";
import { copy } from "./copy";
import type { Submission } from "./submission";

export function CheckResult({ language, submission, onClear }: {
  language: Language;
  submission: Submission;
  onClear: () => void;
}) {
  const text = copy[language];
  const heading = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<Assessment | null>();
  const [online, setOnline] = useState(navigator.onLine);
  const pending = submission.claim && answer === undefined;

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!submission.claim) return;
    let cancelled = false;
    void assessBenefit(submission.claim, language, { via: "companion" }).catch(() => null).then(result => {
      if (!cancelled) setAnswer(result);
    });
    return () => { cancelled = true; };
  }, [submission, language]);

  useEffect(() => {
    if (pending) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pending]);

  if (pending) return (
    <>
      <h1 className="text-3xl font-bold"><span role="status">{text.checking}</span></h1>
      <Button className="mt-4 w-full" variant="outline" onClick={onClear}>{text.clear}</Button>
    </>
  );

  const action = answer?.action ?? { label: text.help, url: sources.helpline };
  const evidence = answer?.evidence;
  let advice = answer?.advice ?? text.unknown;
  if (submission.linkOnly) advice = text.link;
  // Forwarded messages can arrive anywhere. Keep the source's SMS scope in Why.
  if (submission.claim?.request === "sms-bank" && answer?.finding === "contradicted") {
    advice = text.bank;
  }
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="text-3xl leading-tight font-bold text-pretty">
        {advice}
      </h1>
      {!online && <p role="status" className="mt-4 text-muted">{text.offline}</p>}
      <Button asChild className="mt-6 min-h-16 w-full text-center text-xl">
        <a href={action.url} rel="noreferrer">
          {action.label} <ExternalLink aria-hidden />
        </a>
      </Button>
      {evidence && (
        <details className="group mt-3 border-b border-border">
          <summary className="flex min-h-14 cursor-pointer items-center gap-2 font-semibold hover:bg-accent">
            {text.why} <ChevronDown aria-hidden className="group-open:rotate-180" />
          </summary>
          <p>{evidence.scope}</p>
          <OfficialLink href={evidence.source}>{new URL(evidence.source).hostname}</OfficialLink>
          <p className="pb-4 text-muted">
            {recovery[language].checked} <time dateTime={evidence.checked}>
              {new Date(evidence.checked).toLocaleDateString(recovery[language].locale, {
                dateStyle: "medium", timeZone: "UTC",
              })}
            </time>
          </p>
        </details>
      )}
      <Button className="mt-4 w-full" variant="ghost" onClick={onClear}>{text.again}</Button>
    </>
  );
}
