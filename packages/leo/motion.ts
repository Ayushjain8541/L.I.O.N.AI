import { drawLeo } from './art';

type Pose=[number,number,number,number,number,number,number,number,number,number];
export const poses = {
  // tilt, lift, gaze, eyes, brow lift, inner brow, smile, shoulders, palm, thinking paw
  idle:      [0,  0, 0, 1,  0,  0,  6,  0, 0, 0],
  analysing: [-11,-2,-2,1.1, 3,  3,  3, -2, 0, 1],
  safe:      [3,  1, 0,.89, 1,  1, 10,  1, 0, 0],
  caution:   [-4,-3,-1,1.1, 4,  6, -2, -3, 0, 0],
  danger:    [0, -2, 0,.93,-1, -5,  0, -2, 1, 0],
  resolved:  [5,  3, 0,.8,  1,  1,  9,  4, 0, 0],
  greeting:  [7, -2, 1,.85, 3,  0, 10, -1, 1, 0],
} satisfies Record<string,Pose>;
export type Mood=keyof typeof poses;
const tau=Math.PI*2;
const smooth=(x:number)=>{const v=Math.max(0,Math.min(1,x));return v*v*(3-2*v)};
const pulse=(age:number,width:number)=>age>=0 && age<width? Math.sin(Math.PI*age/width)**2:0;
const tr=(node:SVGElement,value:string)=>node.setAttribute('transform',value);
const move=(x:number,y:number)=>'translate('+x+' '+y+')';
const turn=(a:number,x=0,y=0)=>'rotate('+a+' '+x+' '+y+')';
const scale=(x:number,y:number,cx:number,cy:number)=>move(cx,cy)+'scale('+x+' '+y+')'+move(-cx,-cy);

// Exact critically damped spring, independent of refresh rate. On interruption both
// position and velocity are carried forward, including between the pet and a dialog.
export function createRig(container:HTMLElement, bust=false) {
  const art=drawLeo(bust);
  container.append(art.svg);
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const values=poses.idle.slice() as Pose, velocity=values.map(()=>0);
  let state:Mood='idle', awake=true, paused=false, onscreen=true, destroyed=false;
  let frame=0, previous=0, time=0, entered=0, travel=-10;
  let blink=2+Math.random()*2, twitch=3+Math.random()*3, double=false;
  // Secondary gestures decay independently when a new expression interrupts them.
  let energy=0, nod=0, wave=0, relief=0;
  let glance=0, desired=0, nextLook=1.8, lag=0;
  const phase=Math.random()*tau;
  const still=()=>media.matches || paused;
  const visible=()=>!destroyed && awake && onscreen && !document.hidden;
  function paint() {
    const [tilt,lift,look,wide,raise,inner,smile,shoulder,palm,think]=values;
    const stillNow=still();
    const life=stillNow?0:energy;
    const breathing=Math.sin(tau*time/4.35+phase)*life;
    const sway=Math.sin(tau*time/6.7+phase)*life;
    const stride=life*pulse(time-travel,1.12);
    const squash=.014*breathing+.024*stride;
    const h=lift-1.35*breathing+nod-1.8*stride;
    const angle=tilt+1.35*sway+glance*life*.85;
    tr(art.head,move(.65*sway,h)+turn(angle,120,144));
    tr(art.mane,turn((lag-angle)*.36,120,105));
    if(!bust) {
      tr(art.chest,move(0,shoulder*.42)+scale(1-squash*.48,1+squash,120,240));
      tr(art.medal,turn(1.7*sway+stride*3,120,180));
      const wag=life*(6*Math.sin(time*1.54+phase)+2*Math.sin(time*2.48));
      tr(art.tail,turn(wag+2*stride,78,224));
      tr(art.tip,turn(life*7*Math.sin(time*1.54+phase-.64),33,209));
    }
    for(let i=0;i<art.locks.length;i++) {
      const a=i*Math.PI/6;
      tr(art.locks[i]!,move(Math.sin(a)*.65*life*Math.sin(time*1.51+phase-i*.29),
        .55*life*Math.cos(time*1.51+phase-i*.29)));
    }
    const earAge=time-twitch;
    art.ears.forEach((ear,i)=>{
      const side=i?1:-1;
      const flick=life*(pulse(earAge-i*.13,.22)-.36*pulse(earAge-.19-i*.13,.28));
      tr(ear,turn(side*(8*flick+1.2*sway-.5*raise),120+side*43,73));
    });
    tr(art.face,move(glance*life*.55,-.35*breathing+.45*nod));
    for(const {x,s,eye,brow,lid} of art.eyes){
      const b=time-blink-(s+1)*.006;
      const shut=life*(smooth(b/.085)-smooth((b-.103)/.134));
      const closed=Math.max(shut,relief);
      const y=97+nod*.36;
      tr(eye,move(x+look+glance*life,y)+ 'scale(1 '+Math.max(.015,wide*(1-closed))+')');
      eye.style.opacity=String(1-smooth((closed-.75)*4));
      tr(lid,move(x,y+1));
      lid.style.opacity=String(smooth((closed-.68)/.32));
      tr(brow,move(x,74-raise+s*think*2+closed*1.3)+turn(s*inner*3.1));
    }
    tr(art.muzzle,move(0,-.25*breathing+nod*.18));
    art.mouth.setAttribute('d','M103 '+(133-smile*.46)+' Q111 '+(131+smile)+' 120 131 Q129 '+(131+smile)+' 137 '+(133-smile*.46));
    if(bust)return;
    for(const {s,sleeve,foot} of art.arms){
      const left=s===-1;
      const up=left?palm:think;
      const sx=120+s*28,sy=186+shoulder-breathing*1.4;
      const reach=left?-46:-28;
      const dx=sx+reach*up,dy=238-(left?94:80)*up;
      const cx=sx+s*(9+13*up),cy=217-18*up+shoulder;
      sleeve.setAttribute('d','M'+(sx-13)+' '+sy+' Q'+(cx-15)+' '+cy+' '+(dx-13)+' '+dy+
        ' L'+(dx+13)+' '+dy+' Q'+(cx+15)+' '+cy+' '+(sx+13)+' '+sy+' Q'+sx+' '+(sy-20)+' '+(sx-13)+' '+sy);
      tr(foot,move(dx,dy)+turn(left?-15*up:22*up));
      if(left){
        const show=smooth((palm-.18)/.54);
        foot.style.opacity=String(1-show);
        art.hand.style.opacity=String(show);
        tr(art.hand,move(dx,dy)+turn(-10*up+wave)+ 'scale('+(0.78+show*.22)+')');
      }
    }
  }
  function tick(now:number){
    frame=0;
    if(!visible() || still())return;
    const dt=previous?Math.min(.05,(now-previous)/1000):0;
    previous=now;time+=dt;
    if(time>blink+.26) {
      double=!double && Math.random()<.13;
      blink=time+(double ? .12 : 2.2+Math.random()*4.4);
    }
    if(time>twitch+.7)twitch=time+4+Math.random()*6;
    if(time>nextLook){desired=Math.random()*2.4-1.2;nextLook=time+1.6+Math.random()*3}
    glance+=(desired-glance)*(1-Math.exp(-dt*6));
    lag+=(values[0]-lag)*(1-Math.exp(-dt*9));
    const age=time-entered;
    const follow=1-Math.exp(-dt*19);
    energy+=((state==='danger'?0:1)-energy)*(1-Math.exp(-dt*8));
    const nodGoal=state==='safe' ? -1.4*pulse(age,.16)+5*pulse(age-.12,.49)
      : state==='resolved' ? 3*pulse(age-.1,.68) : state==='greeting' ? -2*pulse(age,.53) : 0;
    nod+=(nodGoal-nod)*follow;
    relief+=((state==='resolved'?pulse(age-.12,.6):0)-relief)*follow;
    wave+=((state==='greeting'?11*pulse(age-.23,.56):0)-wave)*follow;
    const target=poses[state];
    for(let i=0;i<values.length;i++){
      const rate=i===8||i===9?11:i>=3&&i<=6?16:13;
      const offset=values[i]!-target[i]!, k=velocity[i]!+rate*offset, decay=Math.exp(-dt*rate);
      values[i]=target[i]!+(offset+k*dt)*decay;
      velocity[i]=(velocity[i]!-rate*k*dt)*decay;
    }
    if(state==='danger' && time-entered>.82){settle();return}
    paint();frame=requestAnimationFrame(tick);
  }
  function settle(){
    poses[state].forEach((v,i)=>{values[i]=v;velocity[i]=0});
    lag=values[0];energy=0;nod=0;wave=0;relief=0;paint();
  }
  function refresh(){
    cancelAnimationFrame(frame);frame=0;previous=0;
    if(!visible())return;
    if(still() || (state==='danger' && time-entered>.82)){settle();return}
    paint();frame=requestAnimationFrame(tick);
  }
  const observer=new IntersectionObserver(entries=>{
    onscreen=entries[entries.length-1]!.isIntersecting;refresh();
  });
  observer.observe(container);
  media.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  refresh();
  return {
    set(next:Mood){
      if(state===next)return;
      state=next;entered=time;
      // Preserve the in-flight frame and its timestamp across rapid input.
      if(!frame || still())refresh();
    },
    travel(){travel=time},
    pause(value:boolean){if(paused!==value){paused=value;refresh()}},
    enable(value:boolean){if(awake!==value){awake=value;refresh()}},
    destroy(){
      destroyed=true;cancelAnimationFrame(frame);observer.disconnect();
      document.removeEventListener('visibilitychange',refresh);
      media.removeEventListener('change',refresh);
      art.svg.remove();
    },
  };
}
