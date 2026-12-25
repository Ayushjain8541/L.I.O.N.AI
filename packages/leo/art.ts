// All poses share a 240 × 260 skeleton. The soles and spine stay registered.
export function drawLeo(bust: boolean) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', bust ? '18 0 204 194' : '0 0 240 260');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'display:block;width:100%;height:100%;overflow:visible;pointer-events:none';
  const prefix = 'leo' + Math.random().toString(36).slice(2);
  function add<K extends keyof SVGElementTagNameMap>(parent: SVGElement, tag: K, attrs: Record<string,string|number> = {}) {
    const node = document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    parent.append(node);
    return node;
  }
  const defs = add(svg,'defs');
  function shade(name:string, colors:string[], cx=38,cy=24,r=79) {
    const id = prefix + name;
    const g = add(defs,'radialGradient',{id,cx:cx+'%',cy:cy+'%',r:r+'%'});
    colors.forEach((color,i)=>add(g,'stop',{offset:i/(colors.length-1),'stop-color':color}));
    return 'url(#'+id+')';
  }
  const forest=shade('forest',['#397955','#17573e','#073427','#04231c']);
  const maneLight=shade('tuft',['#417758','#1b553b','#0b3a2b']);
  const gold=shade('gold',['#ffe69a','#ffc251','#eda02a','#be661c']);
  const faceGold=shade('face',['#ffe59b','#ffca60','#ffb034','#de801e'],42,30,74);
  const cream=shade('cream',['#fffdf1','#ffedca','#eab875']);
  const earPink=shade('ear',['#9b4f20','#c2762d','#ffa94a'],60,72);
  const ink=shade('eye',['#593420','#2a1a12','#130f0d']);
  const nose=shade('nose',['#336451','#133e31','#08251e']);
  const group=(parent:SVGElement)=>add(parent,'g');
  const oval=(parent:SVGElement,cx:number,cy:number,rx:number,ry:number,fill:string)=>
    add(parent,'ellipse',{cx,cy,rx,ry,fill});
  const path=(parent:SVGElement,d:string,fill:string)=>add(parent,'path',{d,fill});
  const line=(parent:SVGElement,d:string,stroke:string,width:number)=>
    add(parent,'path',{d,stroke,'stroke-width':width,'stroke-linecap':'round',fill:'none'});
  const body=group(svg);
  if(bust)body.setAttribute('display','none');
  const tail=group(body);
  line(tail,'M84 227 Q36 249 32 204','#d98623',14);
  line(tail,'M84 224 Q38 246 32 204','#ffbd47',9);
  const tip=group(tail);
  path(tip,'M34 213 C8 207 10 183 31 179 Q39 179 43 172 C54 193 47 204 34 213',forest);
  path(tip,'M21 199 Q19 185 37 183 Q25 189 21 199',maneLight);
  oval(body,120,246,72,8,'#123c2920');
  for (const s of [-1,1]) {
    oval(body,120+s*39,213,29,32,gold);
    oval(body,120+s*49,233,19,15,cream);
  }
  const chest=group(body);
  oval(chest,120,194,49,51,gold);
  oval(chest,120,204,30,38,cream);
  const medal=group(chest);
  path(medal,'M105 180 H135 L132 199 Q130 206 120 211 Q110 206 108 199Z',gold);
  path(medal,'M110 186 H130 L128 198 Q127 202 120 205 Q113 202 112 198Z',forest);
  const head=group(svg);
  const mane=group(head);
  oval(mane,120,98,88,87,forest);
  const locks: SVGGElement[]=[];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const holder=group(mane);
    holder.setAttribute('transform','translate('+(120+65*Math.sin(a))+' '+(98-62*Math.cos(a))+')');
    const lock=group(holder);
    oval(lock,0,0,30.5,30.5,forest);
    locks.push(lock);
  }
  oval(mane,120,98,77,76,forest);
  const ears=[-1,1].map(s=>{
    const ear=group(head);
    oval(ear,120+s*53,60,21,22,gold);
    oval(ear,120+s*53,61,13,14,earPink);
    return ear;
  });
  const face=group(head);
  path(face,'M120 47 C85 43 56 64 58 101 C53 132 80 158 120 160 C160 158 187 132 182 101 C184 64 155 43 120 47Z',faceGold);
  path(face,'M98 55 Q105 42 93 35 Q110 32 120 44 Q124 34 140 35 Q132 39 134 54 Q120 48 98 55',gold);
  const eyes=[-1,1].map(s=>{
    const x=120+s*28;
    const brow=line(face,'M-10 0 Q-2 -6 9 -1','#174735',5.4);
    const eye=group(face);
    oval(eye,0,0,9.6,12.6,ink);
    oval(eye,-2.8,-5,3.1,3.5,'#fffdf4');
    oval(eye,3,4,1.4,1.5,'#e4bd7a');
    const lid=line(face,'M-9 0 Q0 -5 9 0','#352316',3.8);
    oval(face,x+s*13,114,9,4.8,'#f58b4855');
    return {x,s,eye,brow,lid};
  });
  const muzzle=group(face);
  path(muzzle,'M120 112 C97 101 82 117 87 133 C91 146 105 155 120 155 C135 155 149 146 153 133 C158 117 143 101 120 112',cream);
  const mouth=line(muzzle,'','#263428',3.3);
  line(muzzle,'M120 121V131','#263428',3);
  path(muzzle,'M107 114 Q108 107 120 107 Q132 107 133 114 Q133 120 120 125 Q107 120 107 114',nose);
  oval(muzzle,116,111,5,1.5,'#ffffff30');
  function paw(parent:SVGElement){
    const foot=group(parent);
    oval(foot,0,0,17,13,cream);
    for(const x of [-6,5])line(foot,'M'+x+' 11 q-1 -4 1 -7','#dca971',1.9);
    return foot;
  }
  const limbs=group(svg);
  if(bust)limbs.setAttribute('display','none');
  const arms=[-1,1].map(s=>{
    const arm=group(limbs);
    const sleeve=path(arm,'',gold);
    const foot=paw(arm);
    return {arm,sleeve,foot,s};
  });
  const hand=group(limbs);
  oval(hand,0,2,19,18,cream);
  for(const [x,y,angle] of [[-15,-9,-36],[-7,-16,-12],[3,-17,6],[13,-12,25],[18,1,57]] as const){
    oval(hand,x,y,6.5,11,cream).setAttribute('transform','rotate('+angle+' '+x+' '+y+')');
  }
  oval(hand,-1,4,10,8,'#edb67788');
  return {svg,head,mane,locks,ears,face,eyes,muzzle,mouth,tail,tip,chest,medal,arms,hand};
}
