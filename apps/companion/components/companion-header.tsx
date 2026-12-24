"use client";

import { Languages } from "lucide-react";
import Image from "next/image";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export type Language = "en" | "zh-Hans";

export function preferredLanguage(): Language {
  if (location.hash === "#en" || location.hash === "#zh-Hans") return location.hash === "#en" ? "en" : "zh-Hans";
  return /^zh(?:-|$)/i.test(navigator.language) ? "zh-Hans" : "en";
}

export function CompanionHeader({
  language,
  onChange,
}: {
  language: Language;
  onChange: (language: Language) => void;
}) {
  const english = language === "en";
  useEffect(() => {
    const original = document.documentElement.lang;
    document.documentElement.lang = english ? "en-SG" : "zh-Hans";
    return () => { document.documentElement.lang = original; };
  }, [english]);

  return (
    <header className="border-b border-border/70">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-5 py-3 lg:max-w-6xl lg:px-10 lg:py-5">
        <div className="flex items-center gap-2 text-xl font-extrabold tracking-wide min-[360px]:text-2xl" lang="en">
          <Image alt="" src="/lion.svg" width={44} height={44} unoptimized loading="eager" />
          L.I.O.N.
        </div>
        <Button
          variant="outline"
          className="gap-2 rounded-full bg-transparent px-3 py-2 sm:px-4"
          lang={english ? "zh-Hans" : "en"}
          onClick={() => onChange(english ? "zh-Hans" : "en")}
        >
          <Languages aria-hidden size={22} />
          {english ? "中文" : "English"}
        </Button>
      </div>
    </header>
  );
}
