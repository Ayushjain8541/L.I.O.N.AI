"use client";

import { Languages, LifeBuoy, Users, Type } from "lucide-react";
import { leoPortrait } from "../../../packages/leo/view";
import type { Mood } from "../../../packages/leo/motion";
import Image from "next/image";
import { useEffect, useState } from "react";


export type Language = "en" | "zh-Hans";

export function preferredLanguage(): Language {
  if (location.hash === "#en" || location.hash === "#zh-Hans") return location.hash === "#en" ? "en" : "zh-Hans";
  return /^zh(?:-|$)/i.test(navigator.language) ? "zh-Hans" : "en";
}

export function CompanionHeader({
  companion = false,
  recovery = false,
  mood = "idle",
  language,
  onChange,
}: {
  companion?: boolean;
  recovery?: boolean;
  mood?: Mood;
  language: Language;
  onChange: (language: Language) => void;
}) {
  const english = language === "en";
  useEffect(() => {
    const original = document.documentElement.lang;
    document.documentElement.lang = english ? "en-SG" : "zh-Hans";
    return () => { document.documentElement.lang = original; };
  }, [english]);

  const [large,setLarge] = useState(false);
  useEffect(()=>{
    document.documentElement.classList.toggle("large",large);
    return ()=>document.documentElement.classList.remove("large");
  },[large]);
  return (
    <header className="mast">
      <nav aria-label={english ? "Main" : "主菜单"}>
        <a className="brand" href={`/#${language}`} lang="en">
          {!companion && <span ref={leoPortrait} data-mood={mood} aria-hidden="true" style={{width:44,height:44}}><Image alt="" src="/lion.svg" width={44} height={44} unoptimized loading="eager" /></span>}
          L.I.O.N.
        </a>
        {!recovery && <a className="help" href={`/recovery#${language}`}><LifeBuoy aria-hidden/>{english ? "I think I’ve been scammed" : "我可能被骗了"}</a>}
        <button aria-pressed={large} onClick={()=>setLarge(!large)}><Type aria-hidden/>{english?"Larger text":"大字"}</button>
        <button lang={english?"zh-Hans":"en"} onClick={()=>onChange(english?"zh-Hans":"en")}><Languages aria-hidden/>{english?"中文":"English"}</button>
      </nav>
    </header>
  );
}

export function CircleLink({language}:{language:Language}) {
  return <a className="circleLink" href={`/circle#${language}`}><Users aria-hidden/>{language==="en"?"Trusted Circle":"信任圈"}</a>;
}
