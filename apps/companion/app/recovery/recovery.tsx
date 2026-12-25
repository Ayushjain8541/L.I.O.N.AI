"use client";

import {
  ArrowLeft, ChevronDown, ChevronRight, CircleHelp, CreditCard, LockKeyhole, ShieldCheck, Smartphone,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CompanionHeader, preferredLanguage, type Language } from "@/components/companion-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Contacts } from "./contacts";
import { copy } from "./copy";
import { FollowUp, OfficialLink } from "./follow-up";
import { sources } from "./singapore";

const choices = [
  { id: "bank", icon: CreditCard },
  { id: "account", icon: LockKeyhole },
  { id: "device", icon: Smartphone },
  { id: "unsure", icon: CircleHelp },
] as const;
type Step = "choose" | (typeof choices)[number]["id"];

export function Recovery() {
  const [language, setLanguage] = useState<Language>("en");
  const [step, setStep] = useState<Step>("choose");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const text = copy[language];

  useEffect(() => {
    setLanguage(preferredLanguage());
  }, []);

  useEffect(() => { document.title = text.title; }, [text]);

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  return (
    <>
      <CompanionHeader recovery mood={step==="choose"?"caution":"danger"} language={language} onChange={setLanguage} />
      <main className="rescue mx-auto max-w-2xl px-5 pt-4 pb-12 sm:pt-10 lg:max-w-6xl lg:px-10 lg:pt-12">
        {step === "choose" ? (
          <p className="flex min-h-12 items-center gap-3 font-semibold">
            <span className="h-1 w-8 rounded bg-primary" />
            {text.entry}
          </p>
        ) : (
          <Button variant="ghost" className="-ml-4" onClick={() => setStep("choose")}>
            <ArrowLeft aria-hidden /> {text.back}
          </Button>
        )}
        <div className="mt-2 lg:grid lg:grid-cols-2 lg:gap-16 xl:gap-24">
          <div>
            <h1 ref={heading} tabIndex={-1} className="text-4xl leading-tight font-bold tracking-tight text-balance sm:text-5xl">
              {text.headings[step]}
            </h1>
            <p className="mt-3 text-pretty text-muted sm:text-xl">{text.instructions[step]}</p>
            {step === "account" && (
              <details className="group mt-6">
                <summary className={buttonVariants({ className: "w-full min-h-16 text-xl" })}>
                  {text.lockedOut} <ChevronDown aria-hidden className="group-open:rotate-180" />
                </summary>
                <p className="mt-4">{text.recovery}</p>
                <OfficialLink href={sources.accounts}>{text.links.accounts}</OfficialLink>
              </details>
            )}
            {step !== "choose" && step !== "account" && <Contacts text={text} step={step} />}
            {(step === "account" || step === "unsure") && (
              <Button variant="ghost" className="mt-3 -ml-4 text-left text-primary underline underline-offset-4" onClick={() => setStep("bank")}>
                {text.bankFirst}
              </Button>
            )}
          </div>
          {step === "choose" ? (
            <div>
              <div className="mt-6 grid gap-3 lg:mt-0">
                {choices.map(({ id, icon: Icon }) => (
                  <Button key={id} variant="outline" className="incident min-h-20 text-left sm:text-xl" onClick={() => setStep(id)}>
                    <span className="taskIcon"><Icon aria-hidden /></span>
                    {text.choices[id]}
                    <ChevronRight aria-hidden className="ml-auto" />
                  </Button>
                ))}
              </div>
              <p className="mt-5 flex items-start gap-3 text-base text-pretty text-muted sm:text-lg">
                <ShieldCheck aria-hidden className="shrink-0 text-primary" />
                {text.privacy}
              </p>
            </div>
          ) : (
            <FollowUp key={step} text={text} showAccounts={step !== "account"} />
          )}
        </div>
        <a className="circleLink" href={`/#${language}`}><ArrowLeft aria-hidden/>{language==="en"?"Back to home":"返回首页"}</a>
      </main>
    </>
  );
}
