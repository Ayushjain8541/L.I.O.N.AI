import { findings } from './findings';
import { visibleRequest } from './check';
import { createRig, type Mood } from '../../packages/leo/motion';
import style from './leo.css?inline';

// The mascot only controls its own view. Intervention controls remain in their original dialogs.
const dialogs = new Map<HTMLDialogElement,HTMLElement>();
const changes = new EventTarget();
export function leoDialog(dialog: HTMLDialogElement, guide?: HTMLElement) {
  if (guide) dialogs.set(dialog,guide);
  else if (!dialogs.delete(dialog)) return;
  changes.dispatchEvent(new Event('change'));
}

type Match = 'order' | 'instalment';
export function leoMatch(match?: Match) {
  changes.dispatchEvent(new CustomEvent('payment-match', {detail: match}));
}

export function mountLeo() {
  const host = document.createElement('div');
  const root = host.attachShadow({mode:'closed'});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(style);
  root.adoptedStyleSheets = [sheet];
  const box = document.createElement('aside');

  const pet = document.createElement('button');
  pet.id = 'pet';
  const figure = document.createElement('span');
  figure.setAttribute('aria-hidden','true');
  figure.style.cssText='display:block;width:100%;height:100%;pointer-events:none';
  pet.append(figure);
  const rig=createRig(figure);
  rig.enable(false);
  let intent:Mood='idle';
  let recovery=0;
  let lastDialog:HTMLDialogElement | undefined;
  function express() {
    const current=Array.from(dialogs.keys()).pop();
    if (current) {
      clearTimeout(recovery);
      lastDialog=current;
      const target=dialogs.get(current)!;
      if(figure.parentElement!==target)target.append(figure);
      rig.enable(true);
      rig.set(current.getAttribute('role')==='alertdialog' ? 'danger' :
        current.dataset.leoQuestion==='ask' ? 'analysing' : 'caution');
      return;
    }
    if(figure.parentElement!==pet)pet.append(figure);
    rig.enable(!box.hidden && host.isConnected);
    if(lastDialog?.dataset.leoOutcome==='cancelled'){
      intent='resolved';
      recovery=window.setTimeout(()=>{if(intent==='resolved'){intent='idle';express()}},1900);
    }
    lastDialog=undefined;
    rig.set(intent==='idle' && (!menu.hidden || pet.matches(':hover,:focus-visible')) ? 'analysing' : intent);
  }
  pet.onpointerenter=pet.onpointerleave=pet.onfocus=pet.onblur=()=>express();
  const menu = document.createElement('section');
  menu.id = 'leo-menu';
  pet.setAttribute('aria-controls',menu.id);
  menu.hidden = true;
  box.hidden = true;
  const notice = document.createElement('div');
  notice.className = 'payment-match';
  notice.setAttribute('role','status');
  notice.hidden = true;
  box.append(pet,menu,notice);
  root.append(box);
  const abort = new AbortController();
  const {signal} = abort;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let x = 0, y = 0, size = 96;
  let zh = false, ready = false, paused = false, pinned = false;
  let jump: Animation | undefined;
  let drag: {id:number; dx:number; dy:number; moved:boolean} | undefined;
  const t = (en:string,cn:string) => zh ? cn : en;
  let match: Match | undefined;
  let dismissTimer = 0;
  function dismissMatch() {
    clearTimeout(dismissTimer);
    match = undefined;
    notice.hidden = true;
    if (intent === 'safe') { intent = 'idle'; express(); }
  }
  function showMatch() {
    if (!match || !ready || document.hidden || box.hidden || !menu.hidden || drag || !notice.hidden) return;
    rest();
    const order = match === 'order';
    const title = document.createElement('strong');
    title.textContent = order ? t('Order matched','订单相符') : t('Recipient matched','收款人相符');
    notice.replaceChildren(title, order
      ? t('The seller and invoice match your appliance order.', '卖家和发票与您的电器订单相符。')
      : t('The recipient matches your renovation agreement.', '收款人与您的装修合同相符。'));
    notice.hidden = false;
    const left = Math.max(12, Math.min(innerWidth - notice.offsetWidth - 12, x + size/2 - notice.offsetWidth/2));
    notice.style.left = left - x + 'px';
    notice.style.setProperty('--tip', x + size/2 - left + 'px');
    notice.style.bottom = size + 12 + 'px';
    const rect = notice.getBoundingClientRect();
    const pay = document.querySelector('main form button')?.getBoundingClientRect();
    if (rect.top < 8 || (pay && rect.left < pay.right && rect.right > pay.left && rect.bottom > pay.top && rect.top < pay.bottom)) {
      dismissMatch();
      return;
    }
    intent = 'safe';
    express();
    dismissTimer = window.setTimeout(dismissMatch, 9000);
  }
  changes.addEventListener('payment-match', event => {
    dismissMatch();
    match = (event as CustomEvent<Match>).detail;
    showMatch();
  }, {signal});
  document.addEventListener('visibilitychange', showMatch, {signal});
  function position(left:number,top:number) {
    x = Math.max(8,Math.min(innerWidth-size-8,left));
    y = Math.max(8,Math.min(innerHeight-size-8,top));
    Object.assign(box.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});
    menu.style.left = (Math.max(12, Math.min(innerWidth-320,x+size/2-154))-x)+'px';
    menu.style.bottom = size+8+'px';
    menu.style.maxHeight=Math.max(90,y-20)+'px';
  }
  function rest() {
    if(jump && jump.playState==='running'){
      const rect=box.getBoundingClientRect();
      jump.cancel();
      if(rect.width)position(rect.left,rect.top);
    }
    jump = undefined;
  }
  function shut() {
    dismissMatch();
    menu.hidden = true;
    pet.setAttribute('aria-expanded','false');
    intent='idle';
    express();
  }
  function reset() {
    rest();
    shut();
    size = innerWidth < 650 ? 68 : 100;
    position(innerWidth-size-20,innerHeight-size-18);
  }
  function sync() {
    if (!ready || signal.aborted) return;
    box.hidden = dialogs.size > 0 || innerHeight < 260 || innerWidth < 230;
    if (box.hidden) { rest(); shut(); drag = undefined; }
    pet.setAttribute('aria-label', t('Talk to Leo','与 Leo 对话'));
    box.lang = zh ? 'zh-Hans' : 'en';
    box.classList.toggle('still',paused || reduce.matches);
    rig.pause(paused);
    express();
  }
  function glide(nx:number,ny:number) {
    rest();
    const dx=x-nx, dy=y-ny;
    position(nx,ny);
    if (paused || reduce.matches) return;
    rig.travel();
    const at=(k:number)=>'translate('+dx*k+'px,'+dy*k+'px)';
    jump=box.animate([
      {transform:at(1),easing:'cubic-bezier(.3,0,.45,1)'},
      {transform:at(1.035),offset:.15,easing:'cubic-bezier(.42,0,.22,1)'},
      {transform:at(-.025),offset:.82,easing:'cubic-bezier(.24,0,.32,1)'},
      {transform:at(0)}
    ],{duration:1180});
  }
  function patrol() {
    if (!host.isConnected || !ready || paused || pinned || reduce.matches || document.hidden || box.hidden ||
        !notice.hidden || !menu.hidden || drag || pet.matches(':hover,:focus') || innerWidth<850 || document.fullscreenElement) return;
    const next=y>innerHeight-size-45 ? y-64 : innerHeight-size-18;
    // Stay within the side gutter. Never hop across a payment form.
    for (let row=Math.min(next,y)-12; row<Math.max(next,y)+size; row+=14) {
      for(let col=x; col<x+size; col+=16) {
        if(document.elementsFromPoint(col,row).some(el=>el!==host && el.closest('a,button,input,textarea,select,form,[role="button"],[contenteditable]'))) return;
      }
    }
    glide(x,next);
  }
  function action(label:string,run:()=>void) {
    const button=document.createElement('button');
    button.textContent=label;
    button.onclick=e=>{if(e.isTrusted) run()};
    menu.append(button);return button;
  }
  function talk() {
    dismissMatch();
    rest();
    if (!menu.hidden) {shut();return;}
    // Keep the feet fixed when there is room for the speech bubble.
    if(y<500) {
      const roomBelow=innerHeight-y-size-22;
      const below=roomBelow>y-20;
      menu.style.top=below?size+8+'px':'auto';
      menu.style.bottom=below?'auto':size+8+'px';
      menu.style.maxHeight=Math.max(90,below?roomBelow:y-20)+'px';
      box.classList.toggle('below',below);
    } else {
      box.classList.remove('below');menu.style.top='auto';menu.style.bottom=size+8+'px';
    }
    const heading=document.createElement('strong');
    heading.textContent=t('Background checks on','后台检查已开启');
    const site=document.createElement('small');
    site.textContent=location.hostname;
    const message=document.createElement('p');
    message.id='leo-summary';
    message.setAttribute('role','status');
    menu.replaceChildren(heading,site);
    const ask=action(t('Ask L.I.O.N.','询问 L.I.O.N.'), async()=>{
      const opened=await chrome.runtime.sendMessage({type:'lion:leo-popup'}).catch(()=>false);
      if (!ask.isConnected) return;
      if(opened)shut();
      else {
        summary.setAttribute('aria-expanded','false');
        message.textContent=t('Open L.I.O.N. in the Chrome toolbar to check this page.','请从 Chrome 工具栏打开 L.I.O.N. 检查此网页。');
      }
    });
    const summary=action(t('Page summary','网页摘要'),()=>{
      const expand=summary.getAttribute('aria-expanded')!=='true';
      summary.setAttribute('aria-expanded',String(expand));
      message.textContent=expand ? findings[zh?'zh-Hans':'en'][visibleRequest()] : '';
      intent=expand?'caution':'analysing';express();
    });
    summary.setAttribute('aria-expanded','false');
    summary.setAttribute('aria-controls',message.id);
    menu.append(message);
    const close=action('×',()=>{shut();pet.focus()});
    close.className='close';
    close.setAttribute('aria-label',t('Close','关闭'));
    menu.scrollTop=0;
    menu.hidden=false;intent='analysing';express();
    pet.setAttribute('aria-expanded','true');
    ask.focus({preventScroll:true});
  }
  pet.onpointerdown=e=>{
    if(!e.isTrusted || e.button!==0 || !e.isPrimary)return;
    const r=box.getBoundingClientRect();
    rest();position(r.left,r.top);
    drag={id:e.pointerId,dx:e.clientX-x,dy:e.clientY-y,moved:false};
    pet.setPointerCapture(e.pointerId);
  };
  pet.onpointermove=e=>{
    if(!drag || e.pointerId!==drag.id)return;
    const nx=e.clientX-drag.dx,ny=e.clientY-drag.dy;
    if(!drag.moved && Math.hypot(nx-x,ny-y)<6)return;
    drag.moved=true;pinned=true;shut();position(nx,ny);
  };
  let suppress=false;
  pet.onpointerup=e=>{if(drag?.id===e.pointerId){suppress=drag.moved;drag=undefined}};
  pet.onpointercancel=()=>{drag=undefined;suppress=false};
  pet.onclick=e=>{if(e.isTrusted && (!suppress || e.detail===0))talk();suppress=false};
  box.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();shut();pet.focus()}
    if(e.target===pet && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();shut();pinned=true;rest();
      position(x+(e.key==='ArrowLeft'?-40:e.key==='ArrowRight'?40:0),y+(e.key==='ArrowUp'?-40:e.key==='ArrowDown'?40:0));
    }
    e.stopPropagation();
  };
  document.addEventListener('pointerdown',e=>{if(e.target!==host)shut()},{signal,capture:true});
  window.addEventListener('resize',()=>{reset();sync()},{signal});
  changes.addEventListener('change',sync,{signal});
  reduce.addEventListener('change',()=>{rest();sync()},{signal});
  const firstStep=window.setTimeout(patrol,7400);
  const timer=window.setInterval(patrol,15600);
  const settings=(updates:Record<string,chrome.storage.StorageChange>,area:string)=>{
    if(area!=='local')return;
    if(updates.leoPaused){paused=!!updates.leoPaused.newValue;rest();sync()}
    if(updates.leoLanguage){zh=updates.leoLanguage.newValue==='zh-Hans';shut();sync()}
  };
  chrome.storage.onChanged.addListener(settings);
  void Promise.all([chrome.runtime.sendMessage({type:'lion:language'}),chrome.storage.local.get('leoPaused')]).then(([language,prefs])=>{
    if(signal.aborted)return;
    zh=language==='zh-Hans';paused=!!prefs.leoPaused;ready=true;
    const pendingMatch = match;
    document.documentElement.append(host);reset();sync();
    match = pendingMatch;showMatch();
  }).catch(()=>{});
  return ()=>{clearTimeout(dismissTimer);abort.abort();rig.destroy();clearTimeout(recovery);rest();clearTimeout(firstStep);clearInterval(timer);chrome.storage.onChanged.removeListener(settings);host.remove()};
}
