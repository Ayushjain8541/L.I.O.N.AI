"use client";

import { useEffect, useState } from "react";
import { CirclePanel } from "@lion/circle/panel";
import { CompanionHeader, type Language } from "@/components/companion-header";
import { getCircle } from "@/lib/circle";
import "@lion/circle/style.css";

export default function CirclePage() {
  const [language, setLanguage] = useState<Language>("en");
  const [ready, setReady] = useState(false);
  const zh = language === "zh-Hans";
  const title = zh ? "信任圈" : "Trusted Circle";
  useEffect(() => {
    if (location.hash === "#zh-Hans" || (location.hash !== "#en" && /^zh(?:-|$)/i.test(navigator.language))) {
      setLanguage("zh-Hans");
    }
    setReady(true);
  }, []);
  useEffect(() => { document.title = `${title} | L.I.O.N.`; }, [title]);
  return (
    <>
      <CompanionHeader language={language} onChange={setLanguage} />
      <main className="circle-main">
        <h1>{title}</h1>
        {ready && <CirclePanel circle={getCircle()} language={language} pushKey={process.env.NEXT_PUBLIC_CIRCLE_VAPID_KEY} />}
        <a href="/recovery" rel="noreferrer">{zh ? "我被骗了" : "I’ve been scammed"}</a>
      </main>
    </>
  );
}
