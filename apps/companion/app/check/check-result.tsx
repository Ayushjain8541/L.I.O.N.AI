import type { Mood } from "../../../../packages/leo/motion";
import { assessBenefit, type Assessment } from "@lion/truthguard";
import { guide } from "./guide";
import { Delay } from "./delay";
import { TriangleAlert, CircleHelp, Volume2, CircleCheck, ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Language } from "@/components/companion-header";
import { Button } from "@/components/ui/button";
import { copy as recovery } from "../recovery/copy";
import { OfficialLink } from "../recovery/follow-up";
import { sources } from "../recovery/singapore";
import { copy } from "./copy";
import type { Submission } from "./submission";

export function CheckResult({ language, submission, onClear, onReaction }: {
  language: Language;
  submission: Submission;
  onClear: () => void;
  onReaction?: (mood: Mood) => void;
}) {
  const t=guide[language];
  const [expanded,expand]=useState(false);
  const [attempt,retry]=useState(0);
  const [waiting,wait]=useState(false);
  const [speaking,speak]=useState(false);
  const [speechError,setSpeechError]=useState(false);
  useEffect(()=>()=>window.speechSynthesis?.cancel(),[language,attempt]);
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
    setAnswer(undefined);
    let cancelled = false;
    void assessBenefit(submission.claim, language, { via: "companion" }).catch(() => null).then(result => {
      if (!cancelled) setAnswer(result);
    });
    return () => { cancelled = true; };
  }, [submission, language,attempt]);

  useEffect(() => {
    if (pending) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pending]);

  useEffect(() => {
    onReaction?.(pending ? "analysing" : submission.linkOnly ? "caution" :
      answer?.finding === "supported" ? "resolved" :
      answer?.finding === "contradicted" ? "danger" : "caution");
  }, [answer, pending, submission.linkOnly, onReaction]);

  // Respect the public guidance registry’s existing retry interval.
  useEffect(()=>{
    if(answer?.evidence.current!==false)return;
    wait(true);
    const id=setTimeout(()=>wait(false),15*60*1000);
    return ()=>clearTimeout(id);
  },[answer]);
  if (pending) return (
    <>
      <h1 className="text-3xl font-bold"><span role="status">{text.checking}</span></h1>
      <Delay language={language}/>
      <Button autoFocus className="mt-4 w-full" variant="outline" onClick={onClear}>{text.cancel}</Button>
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
  const level=submission.linkOnly?"unknown":answer?.finding==="contradicted"?"high":answer?.finding==="supported"?"safe":
    submission.claim?.request==="sms-bank"||answer?.finding==="unverified"&&answer.evidence.current?"caution":"unknown";
  const Icon=level==="safe"?CircleCheck:level==="unknown"?CircleHelp:TriangleAlert;
  const failed=submission.claim && (answer===null||answer?.evidence.current===false);
  function listen(){
    if(!window.speechSynthesis){setSpeechError(true);return}
    if(speaking){window.speechSynthesis.cancel();speak(false);return}
    setSpeechError(false);
    const voice=new SpeechSynthesisUtterance([t[level],advice,t.limitation].join(". "));
    voice.lang=language==="en"?"en-SG":"zh-CN";
    voice.onend=()=>speak(false);
    voice.onerror=e=>{speak(false);if(!["canceled","interrupted"].includes(e.error))setSpeechError(true)};
    speak(true);window.speechSynthesis.speak(voice);
  }
  return (
    <section className="sheet result">
      <p>{t.review} · {t.types[submission.linkOnly?"link":submission.claim?.scheme??"other"]}</p>
      <div aria-live="polite" className={"risk "+level}><Icon aria-hidden/>{t[level]}</div>
      <h1 ref={heading} tabIndex={-1} className="text-3xl leading-tight font-bold text-pretty">
        {advice}
      </h1>
      <p>{t.limitation}</p>
      {failed&&<div role="alert">{t.fail} {waiting&&answer ? t.wait : <Button variant="outline" onClick={()=>retry(attempt+1)}>{t.retry}</Button>}</div>}
      {!online && <p role="status" className="mt-4 text-muted">{text.offline}</p>}
      <Button asChild className="mt-6 min-h-16 w-full text-center text-xl">
        <a href={action.url} rel="noreferrer">
          {action.label} <ExternalLink aria-hidden />
        </a>
      </Button>
      <p className="external">{t.external}</p>
      {evidence && (
        <details open={expanded} onToggle={event=>expand(event.currentTarget.open)} className="group mt-3 border-b border-border">
          <summary className="flex min-h-14 cursor-pointer items-center gap-2 font-semibold hover:bg-accent">
            {t.reason} <ChevronDown aria-hidden className="group-open:rotate-180" />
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
      <Button variant="outline" onClick={listen}><Volume2 aria-hidden/>{speaking?t.stop:t.listen}</Button>
      {speechError&&<p role="alert">{t.unavailable}</p>}
      <Button variant="ghost" onClick={onClear}>{text.again}</Button>
    </section>
  );
}
