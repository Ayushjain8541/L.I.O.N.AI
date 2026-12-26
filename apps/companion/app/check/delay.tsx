import {useEffect,useState} from "react";
import {guide} from "./guide";
import type {Language} from "@/components/companion-header";
export function Delay({language}:{language:Language}) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{const timer=setTimeout(()=>setSlow(true),3500);return ()=>clearTimeout(timer)},[]);
  return <p aria-live="polite">{slow && guide[language].slow}</p>;
}
