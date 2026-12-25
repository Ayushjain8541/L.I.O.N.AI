import { createRig, type Mood } from './motion';

// Stable React 19 callback ref. A change of expression never remounts the SVG.
export function leoPortrait(node: HTMLSpanElement | null) {
  return mountPortrait(node);
}

export function leoCompanion(node: HTMLSpanElement | null) {
  return mountPortrait(node, undefined, false);
}

export function mountPortrait(node: HTMLSpanElement | null, watchPause?: (pause: (value:boolean)=>void)=>()=>void, bust=true) {
  if (!node) return;
  const root=node.shadowRoot ?? node.attachShadow({mode:'open'});
  const anchor=document.createElement('span');
  anchor.style.cssText='display:block;width:100%;height:100%';
  root.append(anchor);
  const rig=createRig(anchor,bust);
  const unsubscribe=watchPause?.(rig.pause);
  const update=()=>rig.set((node.dataset.mood as Mood) || 'idle');
  const observer=new MutationObserver(update);
  observer.observe(node,{attributes:true,attributeFilter:['data-mood']});
  update();
  return ()=>{unsubscribe?.();observer.disconnect();rig.destroy();anchor.remove()};
}
