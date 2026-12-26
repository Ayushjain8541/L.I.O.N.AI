"use client";

import { ArrowLeft, ArrowRight, ImageIcon, Link2, LockKeyhole, MessageSquareText, ClipboardPaste } from "lucide-react";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { CompanionHeader, CircleLink, preferredLanguage, type Language } from "@/components/companion-header";
import { Button } from "@/components/ui/button";
import { leoCompanion } from "../../../../packages/leo/view";
import type { Mood } from "../../../../packages/leo/motion";
import {Delay} from "./delay";
import { CheckResult } from "./check-result";
import { copy } from "./copy";
import { guide } from "./guide";
import { readScreenshot, type ScreenshotError } from "./screenshot";
import { messageStatus, readSubmission, type Submission } from "./submission";

const paths = {message:MessageSquareText,link:Link2,photo:ImageIcon};
type Mode = "home" | keyof typeof paths;


export function Checker() {
  const [ready,setReady]=useState(false);
  const [language,setLanguage]=useState<Language>("en");
  const [mode,setMode]=useState<Mode>("home");
  const [previous,setPrevious]=useState<Mode>("home");
  const [status,setStatus]=useState<ReturnType<typeof messageStatus>>("empty");
  const [error,setError]=useState<"need"|"badLink"|"manual">();
  const [submission,setSubmission]=useState<Submission>();
  const [reaction,setReaction]=useState<Mood>("analysing");
  const [scan,setScan]=useState<"reading"|ScreenshotError>();
  const [file,setFile]=useState<File>();
  const [preview,setPreview]=useState("");
  const input=useRef<HTMLTextAreaElement>(null);
  const picker=useRef<HTMLInputElement>(null);
  const issue=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(scan&&scan!=="reading")issue.current?.focus()},[scan]);
  const reader=useRef<AbortController|null>(null);
  const t=guide[language], text=copy[language];
  const home=mode==="home", photo=mode==="photo", link=mode==="link";
  const busy=scan==="reading";
  const [attentive,setAttentive]=useState(false);
  const mood=submission?reaction:busy?"analysing":scan?"caution":attentive||status==="ready"?"analysing":home?"greeting":"idle";

  function clear() {
    if(input.current)input.current.value="";
    setStatus("empty");setError(undefined);
  }
  function stop(){
    reader.current?.abort();reader.current=null;setScan(undefined);
  }
  function reset(){
    stop();clear();setFile(undefined);setSubmission(undefined);setMode("home");
  }
  const focusStep=useRef(false);
  useLayoutEffect(()=>{
    if(!focusStep.current)return;
    focusStep.current=false;
    document.querySelector<HTMLElement>("main h1")?.focus({preventScroll:true});
    window.scrollTo(0,0);
  },[mode]);
  function go(next:Mode){
    setAttentive(false);
    focusStep.current=true;
    if(next==="photo")setPrevious(mode);
    setMode(next);setError(undefined);stop();
  }
  useEffect(()=>{
    setLanguage(preferredLanguage());setReady(true);
    window.addEventListener("pagehide",reset);
    return ()=>{window.removeEventListener("pagehide",reset);reader.current?.abort()};
  },[]);
  useEffect(()=>{
    document.title=(home?t.hello:t.titles[mode])+" | L.I.O.N.";
  },[mode,t,home]);
  useEffect(()=>{
    if(!file){setPreview("");return}
    const url=URL.createObjectURL(file);setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  function select(image?:File){
    if(!image||reader.current)return;
    if(!["image/png","image/jpeg","image/webp"].includes(image.type)||image.size>12000000){
      setFile(undefined);setScan("unsupported");return;
    }
    setFile(image);setScan(undefined);
  }
  useEffect(()=>{
    if(!photo||busy||submission)return;
    function pasteImage(e:ClipboardEvent){
      const image=e.clipboardData?.files[0];
      if(image){e.preventDefault();select(image)}
    }
    document.addEventListener("paste",pasteImage);
    return ()=>document.removeEventListener("paste",pasteImage);
  },[photo,busy,submission]);
  async function paste(){
    const box=input.current;
    if(!box)return;
    box.focus();
    try{
      const before=box.value;
      const value=await navigator.clipboard.readText();
      if(!value)throw Error();
      if(box!==input.current||box.value!==before||!box.getClientRects().length)return;
      box.value=value;setStatus(messageStatus(value));setError(undefined);
    }catch{setError("manual")}
  }
  function submit(value:string){
    if(messageStatus(value)!=="ready"){setError("need");input.current?.focus();return}
    const result=readSubmission(value);
    if(link&&(!result.linkOnly||/\s/.test(value.trim()))){setError("badLink");input.current?.focus();return}
    // Keep only the extracted categories once the user confirms a check.
    clear();setFile(undefined);setReaction("analysing");setSubmission(result);
  }
  async function read(){
    if(!file||reader.current)return;
    const controller=new AbortController();reader.current=controller;setScan("reading");
    const result=await readScreenshot(file,controller.signal);
    if(controller.signal.aborted)return;
    reader.current=null;
    if("error" in result||messageStatus(result.text)!=="ready"){
      setScan("error" in result?result.error:"unclear");return;
    }
    setScan(undefined);submit(result.text);
  }
  return <>
    <CompanionHeader companion mood={mood} language={language} onChange={setLanguage}/>
    <main className={home&&!submission?"landing":"journey"}>
      <div className="leo-window" aria-hidden><span className="companion" ref={leoCompanion} data-mood={mood}/></div>
      {submission?<CheckResult language={language} submission={submission} onReaction={setReaction} onClear={()=>{reset();requestAnimationFrame(()=>input.current?.focus())}}/>:<>
        {!home&&<Button variant="ghost" onClick={()=>go(photo?previous:"home")}><ArrowLeft aria-hidden/>{t.back}</Button>}
        {home&&<>
          <div className="welcome">

            <div><h1 tabIndex={-1}>{t.hello}</h1><p>{t.intro}</p></div>
          </div>
        </>}
        <section className="sheet">
          {home?<h2>{t.titles.home}</h2>:<h1 className="taskTitle" tabIndex={-1}>
            <span aria-hidden>{link?<Link2/>:photo?<ImageIcon/>:<MessageSquareText/>}</span>
            {t.titles[mode]}
          </h1>}
          {mode==="message"&&<><p>{t.how}</p><p className="sample">{t.example}</p></>}
          {link&&<p>{t.url}</p>}
          {photo&&<>
            <div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(e.dataTransfer.files[0])}}>
              {preview&&<img src={preview} alt={t.preview} onError={()=>{setFile(undefined);setScan("unclear")}}/>}
              <input hidden type="file" ref={picker} accept="image/png,image/jpeg,image/webp" onChange={e=>{select(e.target.files?.[0]);e.target.value=""}}/>
              <Button disabled={busy} variant={file?"outline":"default"} onClick={()=>picker.current?.click()}><ImageIcon aria-hidden/>{file?t.replace:t.choose}</Button>
              {file?<Button disabled={busy} variant="ghost" onClick={()=>{setFile(undefined);stop()}}>{t.remove}</Button>:<p>{t.drop}</p>}
            </div>
            {busy?<><p role="status">{text.reading}</p><Delay language={language}/><Button autoFocus onClick={stop}>{text.cancel}</Button></>:<>
              {scan&&<p ref={issue} tabIndex={-1} role="alert">{text[scan]}</p>}
              {file&&<Button className="w-full" onClick={read}>{scan?t.retry:t.submit.photo}</Button>}
              <details><summary>{t.devices}</summary>{t.steps.map(s=><p key={s}>{s}</p>)}</details>
              <Button variant="ghost" onClick={()=>go("message")}>{t.titles.message}</Button>
            </>}
          </>}
          <div hidden={photo}>
            <div className="labelrow">
              <label htmlFor="message">{home?t.quick:link?t.link:t.message}</label>
              {!home&&<Button variant="outline" onClick={paste}><ClipboardPaste aria-hidden/>{link?t.pasteLink:t.paste}</Button>}
            </div>
            <div className={home?"quick":"stack"}>
              <textarea id="message" ref={input} disabled={!ready} rows={home?1:link?2:5} placeholder={link?"https://example.com":text.paste}
                aria-describedby="privacy feedback" aria-invalid={status==="tooLong"||error==="badLink"||error==="need"}
                translate="no" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                onInput={e=>{setError(undefined);setStatus(messageStatus(e.currentTarget.value))}}/>
              <Button disabled={!ready||status==="tooLong"} onClick={()=>submit(input.current?.value??"")}>{t.submit[mode]}<ArrowRight aria-hidden/></Button>
            </div>
            <div id="feedback" role="alert">{status==="tooLong"?text.tooLong:error?t[error]:""}</div>
            {status!=="empty"&&<Button variant="ghost" onClick={()=>{clear();input.current?.focus()}}>{text.clear}</Button>}
            {mode==="message"&&<Button variant="ghost" onClick={()=>go("photo")}><ImageIcon aria-hidden/>{t.alternate}</Button>}
          </div>
          <p id="privacy"><LockKeyhole aria-hidden size={20}/>{t.privacy}</p>
        </section>
        {home&&<section className="guided">
          <h2>{language==="en"?"Step-by-step help":"分步指引"}</h2>
          <div className="paths" onFocus={()=>setAttentive(true)} onBlur={()=>setAttentive(false)}>{(Object.keys(paths) as (keyof typeof paths)[]).map(id=>{
            const Icon=paths[id];
            return <button key={id} disabled={!ready} onClick={()=>go(id)}>
              <span><Icon size={26} aria-hidden/></span><ArrowRight aria-hidden/>
              <strong>{t.titles[id]}</strong><small>{t.hints[id]}</small>
            </button>
          })}</div>
        </section>}
        <div className="under"><details><summary>{t.why}</summary><p>{t.detail}</p></details><CircleLink language={language}/></div>
      </>}
    </main>
  </>;
}
