import {createRenderer} from './render3d.js';

'use strict';
/* ===================================================================
   HITOMOSHI — le gardien de la lanterne
   Roguelite d'action en lumière dynamique (Canvas 2D, zéro dépendance).
   =================================================================== */
const W=1280,H=720;
const A={x:70,y:84,w:1140,h:566};              // aire de jeu
const wrap=document.getElementById('wrap'),cv=document.getElementById('c'),hudCv=document.getElementById('hudc'),g=hudCv.getContext('2d');
let SC=1,QUAL=1,R3=null;
const $=id=>document.getElementById(id);
const TAU=Math.PI*2,clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const pick=a=>a[(Math.random()*a.length)|0];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angDiff=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d};
function mulberry(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- Sauvegarde ---------- */
const KEY='hitomoshi.v1';
function loadSave(){const d={embers:0,lv:{},best:0,runs:0,wins:0,syn:{},mbest:{},sanct:false,dmax:0,sel:{map:0,build:0,danger:0}};
  try{return Object.assign(d,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){return d}}
let SV=loadSave();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(SV))}catch(e){}};

/* ---------- Géométrie : obstacles, segments, lumière ---------- */
const OBS=[],LANT=[],SEGS=[];
function addRect(x,y,w,h,o,kind){OBS.push({x,y,w,h,o,kind:kind||'stone'});
  SEGS.push({x1:x,y1:y,x2:x+w,y2:y,o},{x1:x+w,y1:y,x2:x+w,y2:y+h,o},{x1:x+w,y1:y+h,x2:x,y2:y+h,o},{x1:x,y1:y+h,x2:x,y2:y,o})}
for(let i=0;i<6;i++)LANT.push({x:0,y:0,id:i,lit:0,charge:0,zap:0,seed:rnd(10)});

/* ---------- Cartes ---------- */
const MAPS=[
 {id:'sanctuaire',n:'Sanctuaire des cerisiers',d:'Une cour de pierre sous les pétales. Peu de couvert, grandes lignes de tir : la nuit idéale pour apprendre.',
  obs:[[596,256,88,26,'red'],[596,448,88,26,'red'],[176,196,40,40],[1064,196,40,40],[176,494,40,40],[1064,494,40,40]],
  lan:[[262,365],[1018,365],[452,186],[828,186],[452,545],[828,545]],
  names:['Le sentier des lanternes','La cour de pierre','Le bosquet de cerisiers','Le pavillon du vent','Les marches de brume','Le sanctuaire intérieur','Le seuil du torii','Kage no Ō, le roi des ombres'],
  mod:{hp:1,spd:1,cnt:1},w:{},
  boss:{n:'KAGE NO Ō',mech:'kage',eye:'#ffd58a',ringCd:1,chgCd:1,spiral:1,hp:1},
  theme:{moon:0x8fa8ff,moonI:.5,hemiSky:0x34427a,hemiGnd:0x0a0a16,hemiI:.38,fog:0x080b1f,fogD:.013,bg:0x04050d,outer:0x0c1410,
    floor:{h:224,s:10,l:24,moss:110,veg:[112,45],fall:[340,70,66],seal:'255,205,130'},
    trees:'cherry',leaf:[338,20,.55,.55],petal:0xffb3c9,mist:'200,215,255',stone:0x3f4560,torii:true,fire:0}},
 {id:'bambou',n:'Bambouseraie des murmures',d:'Une forêt de tiges où la lumière se perd. Beaucoup de couvert, lignes de vue courtes, spectres et sapeurs en nombre.',
  unl:'Atteindre l\'étage 5 au Sanctuaire',
  obs:[],
  lan:[[170,260],[1110,260],[640,170],[640,590],[400,365],[880,365]],
  names:['La lisière murmurante','Les premières tiges','Le sentier des lucioles','Le puits de brume','La clairière creuse','Le cœur du bambou','La porte de jade','Tengu, le seigneur des bambous'],
  mod:{hp:1.05,spd:1.08,cnt:1.1},w:{spectre:2.2,sapeur:1.8,tireur:.8},
  boss:{n:'TENGU DES BAMBOUS',mech:'tengu',eye:'#8affc0',ringCd:1.5,chgCd:.65,spiral:.7,hp:.95},
  theme:{moon:0x8affd0,moonI:.55,hemiSky:0x2a6a58,hemiGnd:0x06100c,hemiI:.42,fog:0x06150f,fogD:.016,bg:0x030a07,outer:0x07130d,
    floor:{h:150,s:14,l:21,moss:128,veg:[100,60],fall:[110,55,55],seal:'150,255,190'},
    trees:'bamboo',leaf:[110,40,.5,.45],petal:0xb8f0a0,mist:'170,255,210',stone:0x3a5a4a,torii:false,fire:1}},
 {id:'erables',n:'Gorge des érables',d:'Des murs de pierre rouge découpent la gorge en couloirs. Ombres nombreuses, tireurs et pulsars redoutables.',
  unl:'Terminer une run (vaincre un boss)',
  obs:[[200,200,260,22,'wall'],[820,200,260,22,'wall'],[200,498,260,22,'wall'],[820,498,260,22,'wall'],[300,300,22,130,'wall'],[958,300,22,130,'wall'],
       [560,300,28,28],[692,300,28,28],[560,430,28,28],[692,430,28,28]],
  lan:[[160,365],[1120,365],[640,160],[640,590],[440,365],[840,365]],
  names:['L\'entrée de la gorge','Les murs rouges','Le pont des feuilles','Le torrent silencieux','Les marches du vent','La gorge ardente','Le dernier lacet','Oni écarlate, le roi des érables'],
  mod:{hp:1.1,spd:1,cnt:1.18},w:{tireur:1.7,pulsar:2.2,rodeur:.8},
  boss:{n:'ONI ÉCARLATE',mech:'oni',eye:'#ff6a4a',ringCd:.8,chgCd:1.1,spiral:1.6,hp:1.1},
  theme:{moon:0xffb090,moonI:.42,hemiSky:0x5a3a48,hemiGnd:0x14080a,hemiI:.3,fog:0x1a0a0c,fogD:.014,bg:0x0a0405,outer:0x120a08,
    floor:{h:8,s:12,l:22,moss:40,veg:[20,40],fall:[14,85,55],seal:'255,130,100'},
    trees:'maple',leaf:[8,30,.78,.5],petal:0xff8a3a,mist:'255,200,170',stone:0x5a4048,torii:true,fire:0}}];
// tiges de bambou : motif miroir, déterministe
{const half=[[240,150],[320,260],[230,360],[330,470],[250,570],[430,170],[470,300],[430,440],[520,570],[560,190],[540,380]];
 const o=[];for(const[x,y]of half){o.push([x,y,28,28,'bamboo']);o.push([1280-x-28,y,28,28,'bamboo'])}MAPS[1].obs=o}
let MAP=MAPS[0];
function loadMap(m){
  MAP=m;OBS.length=0;SEGS.length=0;
  [[A.x,A.y,A.x+A.w,A.y],[A.x+A.w,A.y,A.x+A.w,A.y+A.h],[A.x+A.w,A.y+A.h,A.x,A.y+A.h],[A.x,A.y+A.h,A.x,A.y]]
    .forEach(q=>SEGS.push({x1:q[0],y1:q[1],x2:q[2],y2:q[3],o:-1}));
  m.obs.forEach((r,i)=>addRect(r[0],r[1],r[2],r[3],100+i,r[4]));
  m.lan.forEach((p,i)=>{const l=LANT[i];l.x=p[0];l.y=p[1];l.lit=0;l.charge=0;l.zap=0;addRect(p[0]-16,p[1]-16,32,32,i,'lantern')});
  if(typeof R3!=='undefined'&&R3)R3.setMap(m)}
loadMap(MAPS[0]);

function segDist(px,py,s){const dx=s.x2-s.x1,dy=s.y2-s.y1,l=dx*dx+dy*dy;
  let t=l?((px-s.x1)*dx+(py-s.y1)*dy)/l:0;t=clamp(t,0,1);return Math.hypot(px-(s.x1+dx*t),py-(s.y1+dy*t))}
// polygone de visibilité (renvoie [x0,y0,x1,y1,...])
function castPoly(px,py,R,skip){
  const segs=[];
  for(const s of SEGS){if(s.o===skip&&skip!==undefined)continue;if(segDist(px,py,s)<R+6)segs.push(s)}
  segs.push({x1:px-R,y1:py-R,x2:px+R,y2:py-R},{x1:px+R,y1:py-R,x2:px+R,y2:py+R},
            {x1:px+R,y1:py+R,x2:px-R,y2:py+R},{x1:px-R,y1:py+R,x2:px-R,y2:py-R});
  const angs=[];
  for(const s of segs){let a=Math.atan2(s.y1-py,s.x1-px);angs.push(a-1e-4,a,a+1e-4);
    a=Math.atan2(s.y2-py,s.x2-px);angs.push(a-1e-4,a,a+1e-4)}
  angs.sort((a,b)=>a-b);
  const pts=[];
  for(const a of angs){
    const dx=Math.cos(a),dy=Math.sin(a);let best=1e9;
    for(const s of segs){
      const sx=s.x2-s.x1,sy=s.y2-s.y1,den=dx*sy-dy*sx;if(den>-1e-9&&den<1e-9)continue;
      const t=((s.x1-px)*sy-(s.y1-py)*sx)/den,u=((s.x1-px)*dy-(s.y1-py)*dx)/den;
      if(t>0&&u>=0&&u<=1&&t<best)best=t}
    if(best<1e9)pts.push(px+dx*best,py+dy*best)}
  return pts}
// ligne de vue
function los(x1,y1,x2,y2,skip){
  for(const s of SEGS){if(s.o===-1||s.o===skip)continue;
    const d1x=x2-x1,d1y=y2-y1,d2x=s.x2-s.x1,d2y=s.y2-s.y1,den=d1x*d2y-d1y*d2x;if(den>-1e-9&&den<1e-9)continue;
    const t=((s.x1-x1)*d2y-(s.y1-y1)*d2x)/den,u=((s.x1-x1)*d1y-(s.y1-y1)*d1x)/den;
    if(t>0&&t<1&&u>=0&&u<=1)return false}
  return true}
function pushOut(o,r,solid=true){
  for(const b of OBS){
    const cx=clamp(o.x,b.x,b.x+b.w),cy=clamp(o.y,b.y,b.y+b.h);let dx=o.x-cx,dy=o.y-cy;const d2=dx*dx+dy*dy;
    if(d2<r*r){
      if(d2>1e-6){const d=Math.sqrt(d2);o.x=cx+dx/d*r;o.y=cy+dy/d*r}
      else{const l=o.x-b.x,rr=b.x+b.w-o.x,t=o.y-b.y,bt=b.y+b.h-o.y,m=Math.min(l,rr,t,bt);
        if(m===l)o.x=b.x-r;else if(m===rr)o.x=b.x+b.w+r;else if(m===t)o.y=b.y-r;else o.y=b.y+b.h+r}
      o.bump=true}}
  const nx=clamp(o.x,A.x+r,A.x+A.w-r),ny=clamp(o.y,A.y+r,A.y+A.h-r);if(nx!==o.x||ny!==o.y)o.bump=true;o.x=nx;o.y=ny}

/* ---------- Entrées ---------- */
const TIERN=['','Cadence','Mesure','Crescendo','Tutti'];
const keys={},mouse={x:W/2+200,y:H/2,down:false,nx:.3,ny:0};
addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code))e.preventDefault();
  if(e.repeat)return;keys[e.code]=true;
  if(S.mode==='play'){
    if(e.code==='Space'||e.code==='ShiftLeft'||e.code==='ShiftRight')tryDash();
    if(e.code==='KeyE')tryPulse();
    if(e.code==='KeyV')toggleCam();
    if(e.code==='KeyP'||e.code==='Escape')setPause(true);
  }else if(S.mode==='pause'&&(e.code==='KeyP'||e.code==='Escape'))setPause(false);
  else if(S.mode==='cards'){const i={Digit1:0,Digit2:1,Digit3:2,Numpad1:0,Numpad2:1,Numpad3:2}[e.code];if(i!==undefined)pickCard(i)}
  else if(S.mode==='market'){
    const i={Digit1:0,Digit2:1,Digit3:2,Digit4:3,Numpad1:0,Numpad2:1,Numpad3:2,Numpad4:3}[e.code];
    const onBtn=document.activeElement&&document.activeElement.tagName==='BUTTON';
    if(i!==undefined)buyOffer(i);
    else if(e.code==='KeyR')$('bReroll').click();
    else if((e.code==='Enter'||e.code==='NumpadEnter'||e.code==='Space')&&!onBtn)$('bNext').click()}
  else if(S.mode==='setup'){
    if((e.code==='Enter'||e.code==='NumpadEnter')&&!(document.activeElement&&document.activeElement.tagName==='BUTTON'))$('bGo').click();
    else if(e.code==='Escape')toTitle()}
  else if(S.mode==='end'){if((e.code==='Enter'||e.code==='NumpadEnter')&&!(document.activeElement&&document.activeElement.tagName==='BUTTON'))$('bAgain').click()}
  else if(S.mode==='title'){
    const sc=SCR.find(id=>!$(id).classList.contains('hide'));
    if(sc==='title'){if((e.code==='Enter'||e.code==='NumpadEnter')&&!(document.activeElement&&document.activeElement.tagName==='BUTTON'))$('bPlay').click()}
    else if(sc&&e.code==='Escape')toTitle()}
  if(e.code==='KeyM')AU.toggle();
});
addEventListener('keyup',e=>{keys[e.code]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;mouse.down=false;if(S.mode==='play')setPause(true)});
function toggleCam(){S.cam3=!S.cam3;
  if(S.cam3){S.yaw=P.aim;try{const r=cv.requestPointerLock&&cv.requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(_){}toast('Vue à la 3ᵉ personne','souris : tourner · ZQSD relatif au regard · V pour revenir','#9fe8ff')}
  else{if(document.pointerLockElement)document.exitPointerLock()}}
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&S.cam3&&S.mode==='play')setPause(true)});
addEventListener('mousemove',e=>{if(S.cam3&&document.pointerLockElement===cv)S.yaw+=e.movementX*.0028});
function setMouse(e){const r=cv.getBoundingClientRect();mouse.nx=((e.clientX-r.left)/r.width)*2-1;mouse.ny=-(((e.clientY-r.top)/r.height)*2-1)}
addEventListener('mousemove',e=>{if(e.target===cv||e.target===hudCv||e.target===wrap)setMouse(e)});
addEventListener('mousedown',e=>{if(e.target!==cv&&e.target!==hudCv)return;setMouse(e);AU.init();
  if(S.mode!=='play')return;
  if(e.button===0)mouse.down=true;else if(e.button===2)tryPulse()});
addEventListener('mouseup',e=>{if(e.button===0)mouse.down=false});
addEventListener('contextmenu',e=>{if(e.target===cv||e.target===hudCv)e.preventDefault()});
function resize(){
  const vw=innerWidth,vh=innerHeight;let w=vw,h=vw*9/16;if(h>vh){h=vh;w=vh*16/9}
  wrap.style.width=w+'px';wrap.style.height=h+'px';wrap.style.setProperty('--u',(w/W)+'px');
  const dpr=Math.min(devicePixelRatio||1,2);SC=clamp(w*dpr/W*QUAL,.5,1.5);
  hudCv.width=Math.round(W*SC);hudCv.height=Math.round(H*SC);
  if(R3)R3.resize(Math.round(w),Math.round(h),Math.min(dpr,1.75)*QUAL)}

/* ---------- Audio procédural ---------- */
const AU={ctx:null,on:true,inten:0,tier:0,boss:false,beam:null,bpm:96,pbpm:96,sd:60/96/4,bd:60/96,rootMul:1,anchorT:0,anchorN:0,nextT:0,nextN:0,melo:0,firing:false,
  init(){if(this.ctx)return;try{const C=this.ctx=new(window.AudioContext||window.webkitAudioContext)();
    this.master=C.createGain();this.master.gain.value=.62;this.master.connect(C.destination);
    const len=C.sampleRate*2.8,buf=C.createBuffer(2,len,C.sampleRate);
    for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)}
    const cv=C.createConvolver();cv.buffer=buf;this.rev=C.createGain();this.rev.gain.value=.9;
    const rg=C.createGain();rg.gain.value=.55;this.rev.connect(cv);cv.connect(rg);rg.connect(this.master);
    this.sfx=C.createGain();this.sfx.gain.value=.9;this.sfx.connect(this.master);this.sfx.connect(this.rev);
    // bus musique → « duck » (pompage sur les temps, creux quand on est touché) → sortie + réverbération
    this.duck=C.createGain();this.duck.connect(this.master);this.duck.connect(this.rev);
    this.mus=C.createGain();this.mus.gain.value=.55;this.mus.connect(this.duck);
    // tampon de bruit partagé (évite de recréer un buffer à chaque coup)
    this.nbuf=C.createBuffer(1,C.sampleRate,C.sampleRate);{const a=this.nbuf.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
    // nappe de fond
    for(const[f,v]of[[73.4,.06],[110,.04],[146.8,.022]]){const o=C.createOscillator(),gn=C.createGain();o.type='sine';o.frequency.value=f;
      const l=C.createOscillator(),lg=C.createGain();l.frequency.value=.07+Math.random()*.1;lg.gain.value=f*.004;l.connect(lg);lg.connect(o.frequency);l.start();
      gn.gain.value=v;o.connect(gn);gn.connect(this.mus);o.start()}
    // ronronnement du faisceau (gain de tenue → enveloppe qui gonfle sur chaque temps)
    const b1=C.createOscillator(),b2=C.createOscillator(),bf=C.createBiquadFilter(),bg2=C.createGain(),bm=C.createGain();
    b1.type='sawtooth';b1.frequency.value=82;b2.type='sine';b2.frequency.value=246;bf.type='lowpass';bf.frequency.value=520;bg2.gain.value=0;bm.gain.value=1;
    b1.connect(bf);b2.connect(bf);bf.connect(bg2);bg2.connect(bm);bm.connect(this.sfx);b1.start();b2.start();this.beam={g:bg2,f:bf,m:bm};
    this.anchorT=this.nextT=C.currentTime+.15;this.anchorN=this.nextN=0;
    if(C.state==='suspended')C.resume()}catch(e){this.ctx=null}},
  toggle(){this.on=!this.on;if(this.master)this.master.gain.value=this.on?.62:0},
  // thème par lieu : tempo + tonalité ; le boss accélère
  theme(map,boss){this.boss=!!boss;this.pbpm=Math.round([94,106,118][map]*(boss?1.14:1));this.rootMul=Math.pow(2,[0,2,-2][map]/12)},
  /* --- horloge rythmique : tout le jeu se cale dessus --- */
  heard(){const C=this.ctx;return C.currentTime-(C.outputLatency||C.baseLatency||.03)},
  pos(){if(!this.ctx||!this.anchorT)return -1;return(this.anchorN+(this.heard()-this.anchorT)/this.sd)/4},   // position en temps (flottant), côté oreille
  off(){const p=this.pos();if(p<0)return 9;return(p-Math.round(p))*this.bd},                                   // écart signé au temps le plus proche (s)
  onBeat(w=.12){return this.on&&Math.abs(this.off())<w},
  qt(){const C=this.ctx,m=Math.max(0,Math.ceil((C.currentTime+.012-this.anchorT)/this.sd));return this.anchorT+m*this.sd},  // prochaine double-croche de la grille
  tone(f,d,type='sine',v=.2,o={}){if(!this.ctx||!this.on)return;const C=this.ctx,t=o.t!==undefined?o.t:C.currentTime+(o.at||0);
    const os=C.createOscillator(),gn=C.createGain();os.type=type;os.frequency.setValueAtTime(f,t);
    if(o.to)os.frequency.exponentialRampToValueAtTime(o.to,t+d);
    gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(v,t+(o.a||.005));gn.gain.exponentialRampToValueAtTime(.0001,t+d);
    let n=os;if(o.lp){const f2=C.createBiquadFilter();f2.type='lowpass';f2.frequency.value=o.lp;os.connect(f2);n=f2}
    n.connect(gn);gn.connect(o.bus||this.sfx);os.start(t);os.stop(t+d+.05)},
  noise(d,v=.2,fr=1200,o={}){if(!this.ctx||!this.on)return;const C=this.ctx,t=o.t!==undefined?o.t:C.currentTime+(o.at||0);
    const s=C.createBufferSource();s.buffer=this.nbuf;s.loop=true;const f=C.createBiquadFilter();f.type=o.type||'bandpass';f.frequency.setValueAtTime(fr,t);
    if(o.to)f.frequency.exponentialRampToValueAtTime(o.to,t+d);f.Q.value=o.q||1;const gn=C.createGain();
    gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(gn);gn.connect(o.bus||this.sfx);s.start(t,Math.random()*.8,d+.05)},
  // gamme hirajoshi (ré par défaut, transposée par le thème)
  note(i){const sc=[0,2,3,7,8];const o=Math.floor(i/5),k=((i%5)+5)%5;return 146.83*this.rootMul*Math.pow(2,(sc[k]+o*12)/12)},
  pluck(f,v=.12,t){this.tone(f,1.6,'triangle',v,{lp:2600,bus:this.mus,a:.003,t});this.tone(f*2,.8,'sine',v*.35,{bus:this.mus,t})},
  chord(){const p=this.pos();return p<0?0:[0,0,2,1][(Math.floor(p/4)%4+4)%4]},
  /* --- séquenceur : 1 pas = 1 double-croche, 16 pas = 1 mesure, progression sur 4 mesures --- */
  step(n,t){
    const k=this.inten,tr=this.tier,s=n%16,bar=(n/16)|0,deg=[0,0,2,1][bar%4],boss=this.boss;
    // battement de lanterne : le faisceau gonfle sur chaque temps, la musique « respire »
    if(s%4===0){
      if(this.firing){const gm=this.beam.m.gain;gm.cancelScheduledValues(t);gm.setValueAtTime(2.4,t);gm.setTargetAtTime(1,t,.11)}
      if(k>.3){this.duck.gain.cancelScheduledValues(t);this.duck.gain.setValueAtTime(.62,t);this.duck.gain.linearRampToValueAtTime(1,t+this.bd*.85)}}
    // taiko
    const kick=v=>{this.tone(122,.26,'sine',v,{to:42,lp:460,t});this.noise(.05,v*.22,190,{type:'lowpass',t})};
    if(k>.12&&s===0)kick(.3+.18*k);
    if(k>.3&&s===8)kick(.26+.16*k);
    if((boss||k>.72)&&(s===4||s===12))kick(.2+.1*k);
    if(k>.55&&(s===6||s===14)&&(bar%2===1))kick(.16);
    // roulement de fin de phrase
    if(k>.4&&bar%4===3&&s>=12)this.tone(150-(s-12)*10,.2,'sine',.18,{to:70,lp:700,t});
    // shaker / hi-hat
    if(k>.28&&s%4===2)this.noise(.045,.03+.03*k,7200,{type:'highpass',t});
    if(k>.62&&s%2===1)this.noise(.025,.018+.012*k,8800,{type:'highpass',t});
    // bois (shime) sur les contretemps
    if(k>.45&&(s===4||s===12))this.tone(s===4?1500:1050,.05,'square',.028,{lp:2600,t});
    // basse syncopée
    if(k>.2&&(s===0||s===6||s===10))this.tone(this.note(deg-5),.42,'triangle',.15*(.5+k),{lp:520,t,bus:this.mus});
    // koto : groove 3-3-2, qui se densifie avec l'intensité et le palier de combo
    const base=[1,0,0,1,0,0,1,0,1,0,0,1,0,0,1,0][s],extra=(tr>=1&&s%2===0)||(tr>=3&&s%2===1&&(n*7)%3===0)||(k>.55&&s%4===2);
    if(base||extra){const seq=[5,7,8,7,9,8,7,6],ni=seq[((n>>1)+bar)%8]+deg;this.pluck(this.note(ni),(.045+.04*k+.012*tr)*(base?1:.7),t)}
    // cloche d'ouverture de mesure
    if(s===0&&(k>.5||tr>=2))this.tone(this.note(deg+12),1.5,'sine',.05+.02*tr,{bus:this.mus,t});
    // nappe d'accord sur les paliers hauts
    if(s===0&&tr>=2)[0,2,3].forEach(d=>this.tone(this.note(deg+d+5),this.bd*4.2,'sine',.035,{bus:this.mus,t,a:.3}))},
  update(dt,firing){
    if(!this.ctx)return;const C=this.ctx,now=C.currentTime;
    this.firing=!!firing&&this.on;
    this.beam.g.gain.setTargetAtTime(firing&&this.on?.07:0,now,.06);this.beam.f.frequency.setTargetAtTime(firing?900:420,now,.1);
    if(this.nextT<now-.3){const m=Math.ceil((now-.05-this.nextT)/this.sd);this.nextT+=m*this.sd;this.nextN+=m}   // onglet endormi : on resynchronise sans rafale
    while(this.nextT<now+.14){const n=this.nextN;
      if(n%4===0&&this.pbpm!==this.bpm){this.bpm=this.pbpm;this.sd=60/this.bpm/4;this.bd=this.sd*4;this.anchorT=this.nextT;this.anchorN=n}
      if(this.on)this.step(n,this.nextT);
      this.nextT+=this.sd;this.nextN++}},
  /* --- sons de jeu : ceux qui sont mélodiques tombent sur la grille --- */
  melodic(v=.09,hi=0){if(!this.ctx||!this.on)return;const seq=[0,2,4,2,3,4,1,3],i=seq[this.melo++%8],d=this.chord();
    const t=this.qt();this.tone(this.note(i+d+7+hi*5),.9,'triangle',v,{lp:3400,t,bus:this.mus});this.tone(this.note(i+d+12+hi*5),.5,'sine',v*.4,{t,bus:this.mus})},
  perfect(){if(!this.ctx||!this.on)return;const t=this.qt(),d=this.chord();
    [0,2,4].forEach((x,i)=>this.tone(this.note(d+x+12),1.1,'sine',.08,{t:t+i*.025,bus:this.mus,lp:5000}));
    this.noise(.12,.05,5200,{type:'highpass',t})},
  tierUp(){if(!this.ctx||!this.on)return;[0,1,2,3,4].forEach((x,i)=>this.tone(this.note(x+9),.6,'triangle',.08,{at:i*.06,lp:3600,bus:this.mus}))},
  hit(){this.tone(rnd(900,1300),.05,'square',.03,{lp:2200})},
  kill(big){this.noise(.22,.12,2200,{to:260});this.tone(big?110:rnd(260,380),big?.7:.22,'triangle',big?.16:.09,{to:big?40:rnd(120,160),lp:1500});this.melodic(big?.13:.075+.015*this.tier,this.tier>=3?1:0)},
  hurt(){this.tone(130,.45,'sawtooth',.28,{to:50,lp:600});this.noise(.2,.18,420,{type:'lowpass'});
    if(this.duck){const g=this.duck.gain,n=this.ctx.currentTime;g.cancelScheduledValues(n);g.setValueAtTime(.12,n);g.linearRampToValueAtTime(1,n+1)}},
  dash(){this.noise(.22,.16,700,{to:3200,q:.6})},
  pulse(){this.tone(180,.9,'sine',.4,{to:50});this.noise(.6,.12,2600,{to:300,q:.5});
    [0,5,8,12].forEach((n,i)=>this.tone(this.note(n+5),1.2,'sine',.07,{at:i*.05}))},
  ignite(){[0,2,3,4,6].forEach((n,i)=>this.tone(this.note(n+5),1.5,'triangle',.11,{at:i*.07,lp:3000}))},
  pickup(){this.tone(this.note(Math.floor(rnd(8,13))),.5,'sine',.09)},
  card(){this.tone(660,.2,'sine',.14);this.tone(990,.3,'sine',.1,{at:.07})},
  orb(){this.tone(rnd(200,260),.35,'sine',.07,{to:120})},
  zap(){this.tone(1400,.12,'sawtooth',.05,{to:300,lp:3000})}};

/* ---------- Données : améliorations et synergies ---------- */
const RAR=[{n:'Commune',c:'#c9c4b8',w:60},{n:'Rare',c:'#7fd6ff',w:30},{n:'Légendaire',c:'#ffd58a',w:9}];
const T={BEAM:'Faisceau',PULSE:'Pulsation',DASH:'Élan',FIRE:'Brasier',LIFE:'Vie',GUARD:'Garde'};
const UP=[
 {id:'lentille',n:'Lentille polie',r:0,t:'BEAM',max:4,d:'Faisceau : +25 % de dégâts.',ap:s=>s.beamDps*=1.25},
 {id:'eventail',n:'Éventail de verre',r:0,t:'BEAM',max:3,d:'Faisceau plus large (+30 %), portée −8 %.',ap:s=>{s.beamAng*=1.3;s.beamRange*=.92}},
 {id:'foyer',n:'Foyer concentré',r:1,t:'BEAM',max:2,d:'Faisceau étroit (−35 %), portée +30 %, dégâts +35 %.',ap:s=>{s.beamAng*=.65;s.beamRange*=1.3;s.beamDps*=1.35}},
 {id:'prisme',n:'Prisme des sept vents',r:2,t:'BEAM',max:1,d:'Le faisceau se divise en trois couleurs. Chacun inflige 62 % des dégâts.',ap:s=>{s.beams=[-.5,0,.5];s.beamMul=.62}},
 {id:'solaire',n:'Rayon solaire',r:2,t:'BEAM',max:1,d:'Dégâts du faisceau +50 %. Plus aucun ralentissement en le maintenant.',ap:s=>{s.beamDps*=1.5;s.fireSlow=1}},
 {id:'nova',n:'Onde de choc',r:0,t:'PULSE',max:3,d:'Pulsation : portée +30 %, dégâts +20 %.',ap:s=>{s.pulseR*=1.3;s.pulseDmg*=1.2}},
 {id:'echo',n:'Écho de cloche',r:0,t:'PULSE',max:3,d:'Pulsation rechargée 22 % plus vite.',ap:s=>s.pulseCd*=.78},
 {id:'carillon',n:'Carillon sacré',r:1,t:'PULSE',max:1,d:'Une pulsation qui touche 4 ombres ou plus te rend 1 PV.',ap:s=>s.pulseHeal=4},
 {id:'supernova',n:'Supernova',r:2,t:'PULSE',max:1,d:'La pulsation laisse un sol de lumière pendant 5 s.',ap:s=>s.pulseZone=true},
 {id:'vif',n:'Sandales de vent',r:0,t:'DASH',max:3,d:'Esquive rechargée 25 % plus vite.',ap:s=>s.dashCd*=.75},
 {id:'souffle',n:'Souffle léger',r:0,t:'DASH',max:3,d:'Vitesse de marche +10 %.',ap:s=>s.speed*=1.1},
 {id:'etincelle',n:'Pas d\'étincelles',r:1,t:'DASH',max:1,d:'L\'esquive laisse une traînée de flammes.',ap:s=>s.dashFire=1},
 {id:'kitsune',n:'Pas du renard',r:2,t:'DASH',max:1,d:'Deux charges d\'esquive, plus longues.',ap:s=>{s.dashMax=2;s.dashDist*=1.3;s.dashInv+=.1}},
 {id:'braise',n:'Braise tenace',r:0,t:'FIRE',max:4,d:'La lumière enflamme les ombres : brûlure 3 s, +8 dégâts/s par exemplaire.',ap:s=>{s.burnOn=true;s.burnDps+=8}},
 {id:'cendres',n:'Cendres vives',r:1,t:'FIRE',max:1,d:'Une ombre qui meurt en brûlant explose et enflamme ses voisines.',ap:s=>s.explode=true},
 {id:'meche',n:'Mèche éternelle',r:1,t:'FIRE',max:1,d:'Les lanternes allumées éclairent +35 % plus loin et brûlent deux fois plus fort.',ap:s=>{s.lanR*=1.35;s.lanDps*=2}},
 {id:'coeur',n:'Cœur de lanterne',r:0,t:'LIFE',max:3,d:'+1 PV maximum et soigne 1 PV.',ap:s=>s.maxHp+=1},
 {id:'halo',n:'Halo élargi',r:0,t:'LIFE',max:3,d:'Halo autour de toi +25 %, brûle un peu plus.',ap:s=>{s.haloR*=1.25;s.haloDps*=1.3}},
 {id:'moisson',n:'Moisson de braises',r:1,t:'LIFE',max:1,d:'+50 % de braises ramassées.',ap:s=>s.emberMul*=1.5},
 {id:'faim',n:'Gardien affamé',r:1,t:'LIFE',max:1,d:'Tous les 14 ombres abattues, tu récupères 1 PV.',ap:s=>s.healKills=14},
 {id:'wisp',n:'Feux follets',r:1,t:'GUARD',max:4,d:'Un feu follet orbite autour de toi : il brûle et éclaire les ombres au contact.',ap:s=>s.wisps+=1},
 {id:'voile',n:'Voile de lumière',r:1,t:'GUARD',max:1,d:'Absorbe un coup par étage.',ap:s=>s.shield=1},
 {id:'aimant',n:'Aimant d\'âme',r:0,t:'GUARD',max:3,d:'Braises et âmes viennent à toi de bien plus loin.',ap:s=>s.magnet*=1.7},
 {id:'givre',n:'Givre de lune',r:0,t:'GUARD',max:2,d:'Les ombres éclairées sont encore plus ralenties.',ap:s=>s.litSlow*=.78},
 {id:'eclipse',n:'Éclipse',r:2,t:'GUARD',max:1,d:'Halo 60 % plus large et 2,5× plus brûlant, mais faisceau −20 %.',ap:s=>{s.haloR*=1.6;s.haloDps*=2.5;s.beamDps*=.8}},
 {id:'regen',n:'Cœur battant',r:1,t:'LIFE',max:2,d:'Récupère 1 PV toutes les 45 s (plus vite par exemplaire).',ap:s=>s.regen+=1},
 {id:'tresor',n:'Trésor de braises',r:1,t:'LIFE',max:2,d:'+0,25 % de dégâts par braise possédée (plafonné à +60 %). Dépenser en marché réduit ce bonus.',ap:s=>s.hoard+=.0025},
 {id:'crit',n:'Œil perçant',r:0,t:'BEAM',max:4,d:'+12 % de chances de coup critique (×2 dégâts).',ap:s=>s.crit+=.12},
 {id:'giga',n:'Grande lentille',r:2,t:'BEAM',max:1,d:'Dégâts du faisceau ×1,4 et portée +15 %.',ap:s=>{s.beamDps*=1.4;s.beamRange*=1.15}},
 {id:'furie',n:'Fureur lumineuse',r:2,t:'BEAM',max:1,d:'Chaque ombre abattue : +5 % de dégâts pendant 5 s (jusqu\'à 10 cumuls).',ap:s=>s.rage=true},
 {id:'chaine',n:'Foudre de lumière',r:1,t:'FIRE',max:2,d:'Une ombre abattue libère des éclairs vers 2 ombres proches.',ap:s=>s.chain+=2},
 {id:'blast',n:'Éclat d\'esquive',r:1,t:'DASH',max:1,d:'Chaque esquive se termine par une onde de lumière.',ap:s=>s.dashBlast=true},
 {id:'ressort',n:'Rebond',r:1,t:'DASH',max:1,d:'Chaque ombre abattue a 30 % de chances de recharger l\'esquive.',ap:s=>s.dashRefund=true},
 {id:'ronce',n:'Ronces de lumière',r:1,t:'GUARD',max:2,d:'Quand tu es touché, des ronces de lumière frappent (70 dégâts) et étourdissent les ombres proches.',ap:s=>s.thorns+=1},
 {id:'sablier',n:'Sablier d\'ambre',r:2,t:'DASH',max:1,d:'L\'esquive suspend le temps : ombres et orbes ralentis de 55 % pendant 0,4 s.',ap:s=>{s.timeSlow=.4}},
 {id:'lueur',n:'Lueur vengeresse',r:1,t:'BEAM',max:2,d:'Le faisceau inflige +30 % de dégâts aux ombres sous 35 % de vie.',ap:s=>s.exec+=1},
 {id:'sceau',n:'Sceau d\'ambre',r:1,t:'PULSE',max:1,d:'Être touché déclenche une pulsation gratuite (une fois toutes les 12 s).',ap:s=>s.autoPulse=12},
 {id:'ecorce',n:'Écorce d\'ancêtre',r:2,t:'LIFE',max:1,d:'+2 PV maximum et soin de 2 PV, mais vitesse −8 %.',ap:s=>{s.maxHp+=2;s.speed*=.92}}];
const UPI={};UP.forEach(u=>UPI[u.id]=u);
const SYN=[
 {id:'tempete',n:'Tempête de braises',need:['braise','nova'],d:'La pulsation enflamme toutes les ombres touchées.',ap:s=>s.pulseBurn=true},
 {id:'soleil',n:'Soleil intérieur',need:['halo','lentille'],d:'Le halo brûle trois fois plus fort.',ap:s=>s.haloDps*=3},
 {id:'kaleido',n:'Kaléidoscope',need:['prisme','foyer'],d:'Les trois faisceaux frappent 45 % plus fort et plus loin.',ap:s=>{s.beamMul*=1.45;s.beamRange*=1.12}},
 {id:'renard',n:'Renard de feu',need:['etincelle','kitsune'],d:'La traînée de flammes dure deux fois plus longtemps et l\'esquive se recharge plus vite.',ap:s=>{s.dashFire=2;s.dashCd*=.8}},
 {id:'phenix',n:'Phénix',need:['coeur','cendres'],d:'Une fois par run, la mort t\'offre une renaissance : 3 PV et une pulsation dévastatrice.',ap:s=>s.phoenix=true},
 {id:'veilleurs',n:'Veilleurs de pierre',need:['meche','braise'],d:'Les lanternes allumées tirent des étincelles sur les ombres proches.',ap:s=>s.lanZap=true},
 {id:'cercle',n:'Cercle sacré',need:['wisp','voile'],d:'Les feux follets détruisent les orbes ennemis et frappent deux fois plus fort.',ap:s=>s.wispShots=true},
 {id:'orage',n:'Orage de braises',need:['chaine','braise'],d:'Les éclairs enflamment les ombres qu\'ils touchent.',ap:s=>s.chainBurn=true},
 {id:'faucon',n:'Œil du faucon',need:['crit','foyer'],d:'Les coups critiques infligent ×3 au lieu de ×2.',ap:s=>s.critMul=3},
 {id:'epines',n:'Armure d\'épines',need:['ronce','voile'],d:'Le voile brisé libère aussi les ronces, et elles frappent deux fois plus fort.',ap:s=>{s.thornsShield=true;s.thorns+=1}},
 {id:'chrono',n:'Fil du temps',need:['sablier','vif'],d:'Le temps suspendu dure 0,3 s de plus et l\'esquive se recharge plus vite.',ap:s=>{s.timeSlow+=.3;s.dashCd*=.85}},
 {id:'resonance',n:'Cloche vengeresse',need:['sceau','nova'],d:'La pulsation gratuite revient toutes les 6 s.',ap:s=>s.autoPulse=6}];

const BASE=()=>({maxHp:4,speed:232,fireSlow:.62,beamDps:54,beamAng:.40,beamRange:440,beams:[0],beamMul:1,
  haloR:138,haloDps:7,pulseR:290,pulseDmg:55,pulseCd:7.5,pulseHeal:0,pulseZone:false,pulseBurn:false,
  dashCd:1.15,dashDist:210,dashInv:.2,dashMax:1,dashFire:0,burnOn:false,burnDps:6,explode:false,
  lanR:178,lanDps:11,lanZap:false,emberMul:1,healKills:0,phoenix:false,
  wisps:0,shield:0,magnet:1,regen:0,crit:0,critMul:2,chain:0,chainBurn:false,dashBlast:false,hoard:0,litSlow:.55,rage:false,dashRefund:false,wispShots:false,thorns:0,timeSlow:0,exec:0,autoPulse:0,thornsShield:false});
let ST=BASE();
const owned={};            // id -> exemplaires
let synFound={};           // synergies actives dans la run

/* ---------- Gardiens (builds de départ), danger ---------- */
const BUILDS=[
 {id:'gardienne',n:'Gardienne',d:'Équilibrée : un faisceau fiable, une esquive polyvalente.',ap:s=>{},lan:0},
 {id:'prismiere',n:'Prismière',d:'Trois faisceaux fins qui couvrent large mais frappent moins fort. 4 PV.',ap:s=>{s.beams=[-.5,0,.5];s.beamMul=.55;s.beamAng*=.6;s.maxHp=4},lan:0},
 {id:'brasier',n:'Brasier',d:'Tout ce que tu éclaires brûle. Lumière affaiblie, pulsation immense. 4 PV.',unl:'Atteindre l\'étage 4',
  ap:s=>{s.burnOn=true;s.burnDps=20;s.beamDps*=.7;s.pulseR*=1.3;s.maxHp=4},lan:0},
 {id:'vif',n:'Esprit vif',d:'Deux esquives et une grande vitesse, mais fragile (3 PV) et faisceau faible.',unl:'Atteindre l\'étage 6',
  ap:s=>{s.dashMax=2;s.speed*=1.18;s.dashCd*=.8;s.beamDps*=.8;s.maxHp=3},lan:0},
 {id:'sentinelle',n:'Sentinelle',d:'7 PV et des lanternes de pierre surpuissantes, mais lente. Une lanterne allumée au départ.',unl:'Allumer les 6 lanternes dans une run',
  ap:s=>{s.maxHp=7;s.speed*=.85;s.lanR*=1.3;s.lanDps*=2;s.beamDps*=.85},lan:1}];
const DANGER=[
 {n:'Veille',d:'La nuit telle qu\'elle est… mais elle ne pardonne plus.',hp:1.2,cnt:1.25,spd:1.04,em:1,elite:.07,dmg:1,ag:1.08,ps:1.03},
 {n:'Nuit noire',d:'Ombres plus nombreuses et plus coriaces. Tirs soutenus, élites fréquentes.',hp:1.65,cnt:1.6,spd:1.1,em:1.15,elite:.16,dmg:1,ag:1.22,ps:1.08},
 {n:'Cauchemar',d:'Plus de tout. Les ombres encerclent, les élites se multiplient.',hp:2.25,cnt:2.05,spd:1.18,em:1.3,elite:.28,dmg:1,ag:1.4,ps:1.14},
 {n:'Abîme',d:'Une marée d\'ombres. Chaque coup fait deux fois plus mal.',hp:3.1,cnt:2.6,spd:1.26,em:1.6,elite:.42,dmg:2,ag:1.6,ps:1.2},
 {n:'Cataclysme',d:'La nuit entière se lève contre toi. Aucune erreur permise.',hp:4.2,cnt:3.2,spd:1.34,em:2.1,elite:.6,dmg:2,ag:1.9,ps:1.28}];
const CFG=Object.assign({map:0,build:0,danger:0},SV.sel||{});
let DG=DANGER[0];
function mapUnlocked(i){return i===0||(i===1&&(SV.mbest.sanctuaire||0)>=5)||(i===2&&SV.wins>0)}
function buildUnlocked(i){return i<2||(i===2&&SV.best>=4)||(i===3&&SV.best>=6)||(i===4&&!!SV.sanct)}
function calcST(extra,onSyn){
  const s=BASE();BUILDS[CFG.build].ap(s);
  const lv=SV.lv;s.maxHp+=lv.hp||0;s.beamDps*=1+.08*(lv.dmg||0);s.speed*=1+.05*(lv.spd||0);s.emberMul*=1+.2*(lv.ember||0);
  const ow=Object.assign({},owned);if(extra)ow[extra]=(ow[extra]||0)+1;
  for(const id in ow)for(let i=0;i<ow[id];i++)UPI[id].ap(s);
  for(const y of SYN)if(y.need.every(id=>ow[id])){y.ap(s);if(onSyn)onSyn(y)}
  return s}
function recompute(){
  ST=calcST(null,y=>{if(!synFound[y.id]){synFound[y.id]=1;if(!SV.syn[y.id]){SV.syn[y.id]=1;save()}onSynergy(y)}})}

/* ---------- État de jeu ---------- */
const S={mode:'title',t:0,stage:1,hit:0,shake:0,flash:0,kills:0,embers:0,boss:null,dim:1,cleared:false,clearT:0,
  queue:[],spawnT:0,banner:null,toasts:[],healCount:0,combo:0,tier:0,comboBeat:0,beatI:-1,beatK:0,beatF:0,perfT:0,stT:0,tideT:0,cam3:false,yaw:0,slow:1,slowT:0,deadT:0,runT:0,win:false,tut:0,allLit:false,wp:[],rageN:0,rageT:0,earned:0,total:0};
const P={x:640,y:365,r:11,hp:5,vx:0,vy:0,inv:0,dashT:0,dvx:0,dvy:0,dashCh:1,dashRec:0,pulseCd:0,aim:0,firing:false,
  tail:[],phoenixUsed:false,flick:0,dead:false,shield:false,regenT:0};
let E=[],SH=[],PK=[],PT=[],ZN=[],RG=[],FL=[],PETAL=[];
for(let i=0;i<10;i++)P.tail.push({x:P.x,y:P.y});
for(let i=0;i<64;i++)PETAL.push({x:rnd(W),y:rnd(H),z:rnd(.4,1),ph:rnd(TAU),sp:rnd(14,34)});

const ED={
  rodeur:{hp:42,sp:124,r:13,dmg:1,em:1,eye:'#ff5c93'},
  tireur:{hp:36,sp:86,r:12,dmg:1,em:2,eye:'#b98aff'},
  fendu:{hp:78,sp:102,r:17,dmg:1,em:2,eye:'#69e6ff'},
  mini:{hp:24,sp:172,r:9,dmg:1,em:0,eye:'#69e6ff'},
  sapeur:{hp:34,sp:168,r:12,dmg:2,em:2,eye:'#ffa03a'},
  spectre:{hp:62,sp:98,r:14,dmg:1,em:3,eye:'#d8e8ff'},
  pulsar:{hp:105,sp:58,r:18,dmg:1,em:4,eye:'#ff7ad8'},
  brute:{hp:290,sp:70,r:25,dmg:2,em:6,eye:'#ff7a3d'},
  faucheur:{hp:76,sp:150,r:14,dmg:1,em:3,eye:'#ff3a3a'},
  tisseur:{hp:96,sp:70,r:15,dmg:1,em:4,eye:'#7affc8'},
  boss:{hp:7400,sp:52,r:50,dmg:2,em:60,eye:'#ffd58a'}};
const COST={rodeur:1,tireur:2,sapeur:1.5,fendu:2.5,spectre:2.5,pulsar:3,brute:5,faucheur:3.5,tisseur:4};
const UNL={rodeur:1,tireur:2,sapeur:3,fendu:3,spectre:4,pulsar:5,brute:4,faucheur:5,tisseur:6};
const WGT={rodeur:5,tireur:2.2,sapeur:1.6,fendu:2,spectre:1.6,pulsar:1.2,brute:1,faucheur:1.5,tisseur:1.2};
const KAN=['一','二','三','四','五','六','七','八'];
const LAST=8;

/* ---------- Particules & effets ---------- */
function spark(x,y,n,c,sp=120,life=.7,size=2.4,o={}){
  for(let i=0;i<n&&PT.length<900;i++){const a=o.a!==undefined?o.a+rnd(-(o.sp||.3),o.sp||.3):rnd(TAU),v=rnd(.2,1)*sp;
    PT.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v+(o.g||0)*0,l:life*rnd(.6,1.2),m:life,s:size*rnd(.6,1.3),c,d:o.d||2.2,g:o.g||0})}}
function ring(x,y,max,c,t=.5,w=3,light=false){RG.push({x,y,r:0,max,t:0,m:t,c,w});if(light)FL.push({x,y,R:max*1.1,t:0,m:t,pow:.9,poly:true,grow:true})}
function flash(x,y,R,t=.25,pow=.8){FL.push({x,y,R,t:0,m:t,pow,poly:false})}
function shake(n){S.shake=Math.max(S.shake,n)}
function hitstop(ms){S.hit=Math.max(S.hit,ms/1000)}
function banner(t,sub,dur=2.6){S.banner={t:0,txt:t,sub,dur}}
function toast(t,sub,col){S.toasts.push({t:0,txt:t,sub,col:col||'#ffd58a'})}
function onSynergy(y){toast('Synergie découverte',y.n+' — '+y.d,'#ff9db8');AU.ignite();if(S.mode==='play'||S.mode==='cards')flash(P.x,P.y,300,.8,1)}

/* ---------- Joueur ---------- */
// direction demandée (clavier) en coordonnées du monde ; en 3e personne, Z = « devant » selon le regard
function moveInput(){
  let ix=(keys.KeyD||(!S.cam3&&keys.ArrowRight)?1:0)-(keys.KeyA||(!S.cam3&&keys.ArrowLeft)?1:0),iy=(keys.KeyS||(!S.cam3&&keys.ArrowDown)?1:0)-(keys.KeyW||(!S.cam3&&keys.ArrowUp)?1:0);
  if(S.cam3){const f=-iy,r=ix,c=Math.cos(S.yaw),n=Math.sin(S.yaw);return{x:c*f-n*r,y:n*f+c*r}}
  return{x:ix,y:iy}}
function tryDash(){
  if(P.dashCh<1||P.dashT>0||P.dead)return;
  const iv=moveInput();let ix=iv.x,iy=iv.y;
  let a=ix||iy?Math.atan2(iy,ix):P.aim;
  const pf=AU.onBeat(.12),dd=ST.dashDist*(pf?1.2:1);
  P.dashCh--;P.dashT=.15;P.dvx=Math.cos(a)*dd/.15;P.dvy=Math.sin(a)*dd/.15;P.inv=Math.max(P.inv,ST.dashInv+(pf?.18:0));
  if(pf){gainCombo(2);AU.perfect();ring(P.x,P.y,120,'255,236,190',.45,4,true)}
  if(ST.timeSlow){S.slow=.45;S.slowT=ST.timeSlow}
  P.dashHit={};AU.dash();spark(P.x,P.y,14,'#ffe2a8',150,.4,2.6)}
function tryPulse(){
  if(P.pulseCd>0||P.dead)return;
  const pf=AU.onBeat(.12);P.pulseCd=ST.pulseCd*(pf?.75:1);const R=ST.pulseR*(pf?1.15:1);let n=0;
  if(pf){gainCombo(2);AU.perfect()}
  for(const e of E){if(e.spawn>0)continue;const d=dist(e,P);
    if(d<R+e.r){n++;const a=Math.atan2(e.y-P.y,e.x-P.x);damage(e,ST.pulseDmg*(pf?1.35:1),true);e.kx+=Math.cos(a)*420;e.ky+=Math.sin(a)*420;
      if(ST.pulseBurn)e.burn=3.5;e.lit=1;if(e.type!=='boss')e.stun=.5;}}
  for(const o of SH){if(dist(o,P)<R){spark(o.x,o.y,6,'#ffe2a8',90,.4);o.dead=true}}
  for(const l of LANT)if(l.lit<1&&Math.hypot(l.x-P.x,l.y-P.y)<R)ignite(l);
  if(ST.pulseHeal&&n>=ST.pulseHeal&&P.hp<ST.maxHp){P.hp++;toast('Carillon','+1 PV','#9be6a8')}
  if(ST.pulseZone)ZN.push({x:P.x,y:P.y,r:R*.55,l:5,m:5,dps:34,c:'255,225,160',kind:'light'});
  ring(P.x,P.y,R,'255,232,180',.55,5,true);ring(P.x,P.y,R*.7,'255,170,120',.45,2);
  spark(P.x,P.y,36,'#ffe9b0',320,.7,2.6);shake(9);hitstop(50);AU.pulse()}
function doThorns(){if(!ST.thorns)return;const R=150;ring(P.x,P.y,R,'170,255,150',.4,4,true);
  for(const o of E)if(o.spawn<=0&&dist(o,P)<R+o.r){damage(o,70*ST.thorns,true);if(o.type!=='boss')o.stun=.6;o.lit=1}}
/* ---------- Tempo : agir sur le temps de la musique nourrit le combo ---------- */
function gainCombo(n){const o=S.tier;S.combo+=n;S.comboBeat=S.beatI;S.tier=Math.min(4,S.combo>>2);AU.tier=S.tier;S.perfT=.55;
  if(S.tier>o){ring(P.x,P.y,190,'255,225,160',.7,3,true);flash(P.x,P.y,240,.4,.9);AU.tierUp();toast(TIERN[S.tier],'+'+9*S.tier+' % de dégâts · la musique s\'enrichit','#ffe3a0')}}
function loseCombo(){if(S.combo>0)ring(P.x,P.y,90,'255,110,120',.4,3);S.combo=0;S.tier=0;AU.tier=0}
function beatTick(){
  const p=AU.pos();if(p<0||!AU.on){S.beatK=0;S.beatF=0;return}
  const bi=Math.floor(p),f=p-bi;S.beatK=Math.pow(1-f,3);S.beatF=f;
  if(bi!==S.beatI){S.beatI=bi;
    if(S.mode==='play'&&!P.dead){
      ring(P.x,P.y,52+S.tier*10,S.tier?'255,225,160':'255,213,138',.42,S.tier?3:2);
      if(S.combo>0&&bi-S.comboBeat>=6){S.combo--;S.tier=Math.min(4,S.combo>>2);AU.tier=S.tier}}}}
// un tireur n'ouvre le feu que sur son temps (chaque ombre a son créneau → volées lisibles, pas de salve unique)
function gate(e,slots=2){
  if(!AU.ctx||!AU.on)return true;const p=AU.pos();if(p<0||e.cd<-AU.bd*2.4)return true;
  if(e.bs===undefined)e.bs=(Math.random()*4)|0;
  return(p-Math.floor(p))<.14&&(Math.floor(p)+e.bs)%slots===0}
function hurtPlayer(n,from){
  if(P.inv>0||P.dead||S.mode!=='play')return;
  if(P.shield){P.shield=false;P.inv=1.1;shake(8);hitstop(60);AU.pulse();ring(P.x,P.y,120,'140,230,255',.5,4,true);spark(P.x,P.y,24,'#9fe8ff',220,.6,2.6);toast('Voile brisé','le coup est absorbé','#9fe8ff');if(ST.thornsShield)doThorns();return}
  n=Math.max(1,Math.round(n*DG.dmg));
  P.hp-=n;P.inv=1;loseCombo();shake(16);S.flash=.55;hitstop(90);AU.hurt();
  const a=Math.atan2(P.y-from.y,P.x-from.x);P.vx=Math.cos(a)*420;P.vy=Math.sin(a)*420;
  spark(P.x,P.y,22,'#ff6a7a',230,.6,2.8);doThorns();
  if(ST.autoPulse&&!(P.autoT>0)&&P.hp>0){P.autoT=ST.autoPulse;const pc=P.pulseCd;P.pulseCd=0;tryPulse();P.pulseCd=Math.max(pc,0)}
  if(P.hp<=0){
    if(ST.phoenix&&!P.phoenixUsed){P.phoenixUsed=true;P.hp=3;P.inv=2.2;ring(P.x,P.y,600,'255,190,120',.9,8,true);
      for(const e of E)if(e.spawn<=0){damage(e,e.type==='boss'?160:9999,true);e.stun=1.2}
      SH.length=0;shake(26);toast('Phénix','La lanterne renaît de ses cendres','#ffb070');AU.pulse();AU.ignite();return}
    P.hp=0;P.dead=true;S.deadT=0;S.slow=.25;S.slowT=2;spark(P.x,P.y,60,'#ffd58a',300,1.4,3)}}

/* ---------- Ennemis ---------- */
function spawnEnemy(type,x,y,o={}){
  const d=ED[type],boss=type==='boss';
  const sc=boss?Math.pow(DG.hp,.7)*MAP.boss.hp:(1+.38*(S.stage-1)+.03*(S.stage-1)*(S.stage-1))*DG.hp*MAP.mod.hp;
  const e={type,x,y,r:d.r,hp:d.hp*sc,mhp:0,sp:d.sp*(1+.03*S.stage)*(boss?1:DG.spd*MAP.mod.spd),dmg:d.dmg,vx:0,vy:0,kx:0,ky:0,t:rnd(10),seed:rnd(TAU),
    spawn:o.spawn===undefined?.9:o.spawn,lit:0,burn:0,slow:1,stun:0,flashT:0,cd:rnd(1,2.2),st:'walk',stT:rnd(1,2.5),aim:0,inv:0,phase:1,
    eye:boss?MAP.boss.eye:d.eye,wander:!!o.wander,sa:0,ex:rnd(.8,1.2),elite:null,emm:1};
  // élites : plus coriaces, plus de braises, un anneau doré
  if(!boss&&!o.wander&&type!=='mini'&&S.stage>=2&&Math.random()<DG.elite){
    e.elite=pick(['blinde','furieux','archer','regen','aegis','volatile']);e.emm=2;
    if(e.elite==='blinde'){e.hp*=2.2;e.r*=1.12}else if(e.elite==='furieux'){e.sp*=1.4;e.hp*=1.2}else if(e.elite==='aegis'){e.hp*=1.2;e.sh=e.hp*.55}else e.hp*=1.3;
    e.ecd=rnd(1.5,2.5)}
  e.mhp=e.hp;E.push(e);if(e.spawn>0)spark(x,y,16,'#6a3aa8',90,.9,2.8);return e}
function freeSpot(minD){
  for(let i=0;i<40;i++){const x=rnd(A.x+40,A.x+A.w-40),y=rnd(A.y+40,A.y+A.h-40);
    if(Math.hypot(x-P.x,y-P.y)<minD)continue;let ok=true;
    for(const b of OBS)if(x>b.x-30&&x<b.x+b.w+30&&y>b.y-30&&y<b.y+b.h+30){ok=false;break}
    if(ok)return{x,y}}
  return{x:A.x+60,y:A.y+60}}
function damage(e,n,force){
  if(e.spawn>0||e.inv>0||e.dead)return;n*=1+.09*S.tier;
  if(e.sh>0){e.sh-=n;if(Math.random()<.2)spark(e.x+rnd(-e.r,e.r),e.y+rnd(-e.r,e.r),1,'#9fe8ff',60,.3,2);if(e.sh>0)return;n=-e.sh;e.sh=0;ring(e.x,e.y,e.r*3,'160,230,255',.3,3)}
  e.hp-=n;if(force||n>6)e.flashT=.09;
  if(force||Math.random()<.12){spark(e.x,e.y,force?8:1,'#ffe3a0',100,.35,2)}
  if(e.hp<=0)killEnemy(e)}
function killEnemy(e){
  if(e.dead)return;e.dead=true;S.kills++;if(S.mode==='play'&&AU.onBeat(.13))gainCombo(1);const big=e.type==='brute'||e.type==='boss';
  spark(e.x,e.y,big?60:18,'#b98aff',big?300:170,.9,2.8);spark(e.x,e.y,big?40:12,'#ffe3a0',big?260:150,.7,2.4);
  flash(e.x,e.y,big?260:110,big?.7:.3,.8);AU.kill(big);shake(big?14:3);hitstop(big?110:28);
  ring(e.x,e.y,big?160:60,'200,160,255',.4,2);
  const em=Math.round(ED[e.type].em*ST.emberMul*e.emm*(DG.em));
  for(let i=0;i<em;i++)PK.push({x:e.x,y:e.y,vx:rnd(-90,90),vy:rnd(-90,90),k:'e',l:30});
  if(Math.random()<(e.type==='boss'?0:.045)||(e.type==='brute'&&Math.random()<.35))PK.push({x:e.x,y:e.y,vx:0,vy:0,k:'h',l:20});
  if(e.elite==='volatile'&&S.mode==='play'){ring2(e,8,rnd(TAU),150,'#ffa03a');ring(e.x,e.y,100,'255,150,60',.4,4,true);if(dist(e,P)<100)hurtPlayer(1,e)}
  if(e.type==='fendu'){for(let i=0;i<(S.stage>=5?3:2);i++){const m=spawnEnemy('mini',e.x+rnd(-8,8),e.y+rnd(-8,8),{spawn:.25});m.kx=rnd(-200,200);m.ky=rnd(-200,200)}}
  if(ST.explode&&e.burn>0){ring(e.x,e.y,90,'255,150,60',.4,3);
    for(const o of E)if(o!==e&&!o.dead&&o.spawn<=0&&dist(o,e)<90){damage(o,38,true);o.burn=3}}
  if(ST.rage){S.rageN=Math.min(10,S.rageN+1);S.rageT=5}
  if(ST.dashRefund&&P.dashCh<ST.dashMax&&Math.random()<.3){P.dashCh++;spark(P.x,P.y,8,'#ffe2a8',120,.4,2)}
  if(ST.chain&&e.type!=='boss'){let n=0;const near=E.filter(o=>o!==e&&!o.dead&&o.spawn<=0&&dist(o,e)<230&&los(e.x,e.y,o.x,o.y)).sort((a,b)=>dist(a,e)-dist(b,e));
    for(const o of near){if(n++>=ST.chain)break;damage(o,34,true);o.lit=1;if(ST.chainBurn)o.burn=3.5;
      RG.push({x:e.x,y:e.y,x2:o.x,y2:o.y,t:0,m:.2,c:'255,230,170',line:true});AU.zap()}}
  if(ST.healKills){S.healCount++;if(S.healCount>=ST.healKills){S.healCount=0;if(P.hp<ST.maxHp){P.hp++;toast('Gardien affamé','+1 PV','#9be6a8')}}}
  if(e.type==='boss'){bossDown(e)}}
function bossDown(e){
  for(const o of E)if(o!==e&&!o.dead){o.dead=true;spark(o.x,o.y,20,'#b98aff',200,.8)}
  SH.length=0;S.slow=.18;S.slowT=2.4;ring(e.x,e.y,900,'255,230,170',1.6,10,true);ring(e.x,e.y,500,'255,160,160',1.2,4);
  for(let i=0;i<5;i++)setTimeout(()=>{if(S.mode==='play')ring(e.x+rnd(-80,80),e.y+rnd(-80,80),300,'255,220,160',.8,3,true)},i*220);
  shake(30);flash(e.x,e.y,900,1.4,1);S.dim=1}
function ring2(e,n,off,sp,col='#b98aff'){sp*=DG.ps;for(let i=0;i<n;i++){const a=off+i*TAU/n;SH.push({x:e.x,y:e.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:7,l:7,c:col})}AU.orb()}
function fan(e,a,n,spread,sp,col){for(let i=0;i<n;i++)shoot(e,a+(i-(n-1)/2)*spread,sp,col)}
// mine : orbe immobile, armée après `arm` s, éclate en anneau à l'expiration ; détruite par le faisceau
function mine(x,y,arm,l,burst){SH.push({x,y,vx:0,vy:0,r:11,l,c:'#ffc04a',arm,burst,mine:true});spark(x,y,10,'#ffc04a',60,.5,2.4);ring(x,y,26,'255,190,80',arm,2)}
function lead(e,sp){const d=dist(e,P),t=Math.min(.8,d/sp)*.75;return Math.atan2(P.y+P.vy*t-e.y,P.x+P.vx*t-e.x)}
function shoot(e,a,sp=200,col){sp*=DG.ps;SH.push({x:e.x+Math.cos(a)*e.r,y:e.y+Math.sin(a)*e.r,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:7,l:6,c:col||'#b98aff'});AU.orb()}

function updateEnemy(e,dt){
  e.t+=dt;if(e.flashT>0)e.flashT-=dt;
  if(e.spawn>0){e.spawn-=dt;return}
  if(e.inv>0)e.inv-=dt;
  if(e.elite==='regen'&&!e.lit&&e.hp<e.mhp){e.hp=Math.min(e.mhp,e.hp+e.mhp*.06*dt);if(Math.random()<dt*8)spark(e.x+rnd(-e.r,e.r),e.y+rnd(-e.r,e.r),1,'#9be6a8',40,.5,2)}
  if(e.sh>0&&Math.random()<dt*10){const a=rnd(TAU);spark(e.x+Math.cos(a)*e.r*1.5,e.y+Math.sin(a)*e.r*1.5,1,'#9fe8ff',20,.4,2.4)}
  // brûlure
  if(e.burn>0){e.burn-=dt;damage(e,ST.burnDps*dt);if(Math.random()<dt*14)spark(e.x+rnd(-e.r,e.r),e.y+rnd(-e.r,e.r),1,'#ff9a4a',50,.5,2);
    if(ST.burnSpread)for(const o of E)if(o!==e&&o.spawn<=0&&dist(o,e)<70)o.burn=Math.max(o.burn,2)}
  const sl=e.lit>0?ST.litSlow:1;e.slow=lerp(e.slow,sl,Math.min(1,dt*8));
  // recul
  const kd=Math.min(1,dt*7);
  if(e.stun>0){e.stun-=dt;e.x+=e.kx*dt;e.y+=e.ky*dt;e.kx-=e.kx*kd;e.ky-=e.ky*kd;pushOut(e,e.r);return}
  const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1,ang=Math.atan2(dy,dx);let tx=0,ty=0,spd=e.sp*e.slow;
  if(e.wander){e.sa+=dt*rnd(-1,1);ang;tx=Math.cos(e.seed+e.t*.3)*spd*.5;ty=Math.sin(e.seed*1.3+e.t*.25)*spd*.5}
  else switch(e.type){
    case'rodeur':case'fendu':case'mini':{
      // encerclement : approche en arc, côté fixé par la graine ; se resserre près du joueur
      const side=Math.sin(e.seed*7)>0?1:-1,flank=(e.type==='mini'||S.stage<2)?0:clamp((d-110)/320,0,1)*(.7+.18*CFG.danger);
      const a=ang+Math.sin(e.t*1.8+e.seed)*.4+side*flank;tx=Math.cos(a)*spd;ty=Math.sin(a)*spd;
      if(e.type==='rodeur'&&(S.stage>=3||CFG.danger>=1)){e.stT-=dt;
        if(e.st==='walk'&&e.stT<=0&&d<300&&d>110){e.st='wind';e.stT=.38;e.aim=ang;e.ex=1.9}
        else if(e.st==='wind'){e.ex=1.9;tx=ty=0;if(e.stT<=0){e.st='lunge';e.stT=.32}}
        else if(e.st==='lunge'){tx=Math.cos(e.aim)*spd*2.7;ty=Math.sin(e.aim)*spd*2.7;e.ex=1.3;if(e.stT<=0){e.st='walk';e.stT=rnd(2.2,4)/DG.ag}}}
      break}
    case'tireur':{
      const want=d>340?1:d<230?-1:0;const perp=ang+Math.PI/2;
      tx=Math.cos(ang)*want*spd+Math.cos(perp)*spd*.55*(Math.sin(e.seed)>0?1:-1);ty=Math.sin(ang)*want*spd+Math.sin(perp)*spd*.55*(Math.sin(e.seed)>0?1:-1);
      e.cd-=dt;if(e.cd<.5&&e.cd>0)e.ex=1.6;else e.ex=1;
      if(e.cd<=0&&gate(e)){if(d<640&&los(e.x,e.y,P.x,P.y)){const n=(S.stage>=4||CFG.danger>=2)?3:S.stage>=2||CFG.danger>=1?2:1;
          if(n===2){shoot(e,lead(e,235)-.07,235);shoot(e,lead(e,235)+.07,235)}else fan(e,lead(e,235),n,.2,235)}
        e.cd=rnd(1.5,2.3)*Math.max(.55,1-.03*S.stage)/DG.ag}break}
    case'brute':{
      e.stT-=dt;
      if(e.st==='walk'){tx=Math.cos(ang)*spd;ty=Math.sin(ang)*spd;if(e.stT<=0&&d<520){e.st='wind';e.stT=.85;e.aim=ang}}
      else if(e.st==='wind'){e.aim=angDiff(ang,e.aim)*dt*1.5+e.aim;e.ex=1.5;if(e.stT<=0){e.st='charge';e.stT=.6;e.ex=1}}
      else if(e.st==='charge'){tx=Math.cos(e.aim)*620;ty=Math.sin(e.aim)*620;if(e.stT<=0||e.bump){e.st='rest';e.stT=1.0;brutShock(e)}}
      else{if(e.stT<=0){if(e.again){e.again=false;e.st='wind';e.stT=.6;e.aim=ang}else{e.st='walk';e.stT=rnd(1.6,2.7)/DG.ag}}}
      break}
    case'sapeur':{
      if(e.st==='walk'){const a=ang+Math.sin(e.t*2.4+e.seed)*.4;tx=Math.cos(a)*spd;ty=Math.sin(a)*spd;if(d<78){e.st='fuse';e.stT=.75;e.ex=2}}
      else if(e.st==='fuse'){e.stT-=dt;e.ex=1.6+.8*Math.sin(e.t*40);
        if(e.stT<=0){ring(e.x,e.y,105,'255,150,60',.45,5,true);flash(e.x,e.y,160,.4,1);spark(e.x,e.y,34,'#ffa03a',260,.7,2.8);shake(10);AU.kill(true);
          if(S.mode==='play'&&dist(e,P)<105+P.r)hurtPlayer(2,e);
          for(const o of SH)if(dist(o,e)<105)o.dead=true;
          e.hp=0;e.emm=.5;killEnemy(e);return}}
      break}
    case'spectre':{
      const a=ang+Math.sin(e.t*1.3+e.seed)*.9;tx=Math.cos(a)*spd;ty=Math.sin(a)*spd;
      if(e.st==='walk'){e.cd-=dt;if(e.cd<=0&&d>140){e.st='fade';e.stT=.5;e.inv=.5}}
      else if(e.st==='fade'){e.stT-=dt;e.inv=Math.max(e.inv,.1);tx=ty=0;
        if(e.stT<=0){let tries=0,nx,ny;do{const aa=rnd(TAU),rr=rnd(150,250);nx=clamp(P.x+Math.cos(aa)*rr,A.x+30,A.x+A.w-30);ny=clamp(P.y+Math.sin(aa)*rr,A.y+30,A.y+A.h-30);tries++}
          while(tries<20&&OBS.some(b=>nx>b.x-26&&nx<b.x+b.w+26&&ny>b.y-26&&ny<b.y+b.h+26));
          spark(e.x,e.y,12,'#d8e8ff',100,.5,2.4);e.x=nx;e.y=ny;e.vx=e.vy=0;e.st='walk';e.cd=rnd(3,4.2)/DG.ag;e.inv=.15;spark(nx,ny,14,'#d8e8ff',110,.5,2.4);
          if(los(nx,ny,P.x,P.y))fan(e,Math.atan2(P.y-ny,P.x-nx),CFG.danger>=2?5:3,.22,205,'#d8e8ff')}}
      break}
    case'pulsar':{
      const want=d>380?1:d<250?-1:0;tx=Math.cos(ang)*want*spd;ty=Math.sin(ang)*want*spd;
      e.cd-=dt;e.ex=e.cd<.7?1.7:1;
      if(e.cd<=0&&gate(e,4)){const n=Math.min(14,8+2*Math.floor(S.stage/3));ring2(e,n,e.t,125,'#ff7ad8');e.cd=rnd(2.7,3.4)/DG.ag;if(S.stage>=4||CFG.danger>=2)e.rt=.5;e.rn=n}
      if(e.rt>0){e.rt-=dt;if(e.rt<=0)ring2(e,e.rn,e.t+Math.PI/e.rn,110,'#ff9ae8')}break}
    case'faucheur':{
      // tournoie autour du joueur, puis fonce (télégraphe) et libère une onde de faux
      if(e.st==='walk'){const side=Math.sin(e.seed*5)>0?1:-1,rr=d>230?1:d<170?-1:0,pa=ang+side*Math.PI/2;
        tx=Math.cos(ang)*rr*spd+Math.cos(pa)*spd*.9;ty=Math.sin(ang)*rr*spd+Math.sin(pa)*spd*.9;
        e.cd-=dt;if(e.cd<=0&&d<420&&los(e.x,e.y,P.x,P.y)){e.st='wind';e.stT=.55;e.aim=ang}}
      else if(e.st==='wind'){e.stT-=dt;e.ex=1.9;e.aim+=angDiff(lead(e,640),e.aim)*dt*3;tx=ty=0;if(e.stT<=0){e.st='charge';e.stT=.34}}
      else if(e.st==='charge'){e.stT-=dt;e.ex=1.3;tx=Math.cos(e.aim)*700;ty=Math.sin(e.aim)*700;
        if(e.stT<=0||e.bump){e.st='rest';e.stT=.9;fan(e,e.aim,3,.28,250,'#ff5a5a');ring(e.x,e.y,70,'255,90,90',.3,3,true)}}
      else{e.stT-=dt;if(e.stT<=0){e.st='walk';e.cd=rnd(1.6,2.8)/DG.ag}}
      break}
    case'tisseur':{
      // garde ses distances ; alterne sceaux piégés (mines) autour du joueur et orbes à tête chercheuse
      const want=d>420?1:d<300?-1:0;tx=Math.cos(ang)*want*spd;ty=Math.sin(ang)*want*spd;
      e.cd-=dt;e.ex=e.cd<.8?1.7:1;
      if(e.cd<=0&&gate(e,4)){e.cd=rnd(3.4,4.4)/DG.ag;e.k=(e.k||0)+1;
        if(e.k%2){const n=3+(CFG.danger>=2?1:0);for(let i=0;i<n;i++){const a=rnd(TAU),r=i?rnd(60,120):0;mine(clamp(P.x+Math.cos(a)*r,A.x+30,A.x+A.w-30),clamp(P.y+Math.sin(a)*r,A.y+30,A.y+A.h-30),.9,5.5,6)}}
        else for(let i=0;i<2;i++){shoot(e,ang+(i?.5:-.5),120,'#7affc8');const o=SH[SH.length-1];o.hom=1.15;o.l=5;o.r=8}}
      break}
    case'boss':bossAI(e,dt,d,ang);tx=e.mx||0;ty=e.my||0;break}
  // élite archer : tire en plus de son comportement normal
  if(e.elite==='archer'&&e.type!=='tireur'&&!e.wander){e.ecd-=dt;if(e.ecd<=0){if(d<560&&los(e.x,e.y,P.x,P.y))shoot(e,lead(e,215),215,'#ffd070');e.ecd=rnd(2,2.9)/DG.ag}}
  e.vx=lerp(e.vx,tx,Math.min(1,dt*(e.st==='charge'||e.st==='lunge'?30:6)));e.vy=lerp(e.vy,ty,Math.min(1,dt*(e.st==='charge'||e.st==='lunge'?30:6)));
  e.x+=(e.vx+e.kx)*dt;e.y+=(e.vy+e.ky)*dt;e.kx-=e.kx*kd;e.ky-=e.ky*kd;e.bump=false;pushOut(e,e.r);
  if(e.type==='brute'&&e.st==='charge'&&e.bump){e.stT=0;e.bump=false}
  e.lit=Math.max(0,e.lit-dt*0);
  // contact
  if(S.mode==='play'&&!e.wander&&e.st!=='rest'&&e.st!=='fade'&&e.type!=='sapeur'&&dist(e,P)<e.r+P.r*.8)hurtPlayer(e.dmg,e)}
function brutShock(e){ring2(e,10,e.aim,165,'#ff7a3d');ring(e.x,e.y,120,'255,140,70',.4,5,true);shake(9);AU.kill(true);
  if(S.mode==='play'&&dist(e,P)<115+P.r)hurtPlayer(1,e);e.again=(CFG.danger>=2||S.stage>=6)&&Math.random()<.45}
function bossAI(e,dt,d,ang){
  const r=e.hp/e.mhp,ph=r>.7?1:r>.42?2:r>.2?3:4,mech=MAP.boss.mech,ag=DG.ag;
  if(ph!==e.phase){e.phase=ph;e.inv=2.4;e.stun=0;e.st='walk';ring(e.x,e.y,700,'210,150,255',1.2,8,true);shake(24);hitstop(160);
    SH.length=0;S.dim=ph===2?.8:ph===3?.66:.55;
    banner(ph===2?'Les ténèbres s\'épaississent':ph===3?'L\'ombre se déchaîne':'La nuit se referme',ph===2?'ta lumière faiblit':ph===3?'tout devient obscur':'dernier souffle',2.4);
    const n=ph===2?3:ph===3?4:3;for(let i=0;i<n;i++){const s=freeSpot(250);spawnEnemy(ph===2?'rodeur':ph===3?(i%2?'faucheur':'tireur'):'spectre',s.x,s.y)}
    e.cd=1.5;e.sum=4;e.chg=3;e.mc=4;e.cc=0}
  e.mx=0;e.my=0;e.ex=1+.12*Math.sin(e.t*3);
  if(e.inv>0){e.cd=Math.max(e.cd,.8);return}
  const sp=e.sp*(ph===1?1:ph===2?1.25:ph===3?1.6:1.85)*e.slow;
  if(e.st==='walk'){
    if(d>190){e.mx=Math.cos(ang)*sp;e.my=Math.sin(ang)*sp}
    e.cd-=dt;e.sum=(e.sum===undefined?6:e.sum)-dt;e.chg=(e.chg===undefined?5:e.chg)-dt;e.mc=(e.mc===undefined?5:e.mc)-dt;
    // tirs de base : anneaux (phases 1-2), spirale (3-4, doublée en 4)
    if(ph<3){if(e.cd<=0&&gate(e,2)){ring2(e,ph===1?12:16,e.t,ph===1?160:185);e.cd=(ph===1?2.6:2.2)*MAP.boss.ringCd/ag}}
    else{e.spT=(e.spT||0)+dt;const cyc=e.spT%(ph===4?10:8.5);
      if(cyc<(ph===4?6.5:5.2)){e.fT=(e.fT||0)-dt;if(e.fT<=0){e.fT=.15/MAP.boss.spiral/(ph===4?1.25:1);e.spA=(e.spA||0)+.42;shoot(e,e.spA,180,'#ff8fb8');shoot(e,e.spA+Math.PI,180,'#ff8fb8');if(ph===4){shoot(e,e.spA+Math.PI/2,170,'#ff8fb8');shoot(e,e.spA-Math.PI/2,170,'#ff8fb8')}}}
      if(e.cd<=0&&gate(e,2)){fan(e,lead(e,200),5,.16,200,'#ffb0d0');e.cd=3.2/ag}}
    // invocations
    if(e.sum<=0){e.sum=(ph===1?8.5:ph===2?7.5:7)/ag;const n=ph>=3?3:3;for(let i=0;i<n;i++){const s=freeSpot(220);spawnEnemy(ph===1?'rodeur':ph===2?(i?'rodeur':'sapeur'):(i%2?'tireur':'faucheur'),s.x,s.y)}toast('Les ombres répondent','','#b98aff')}
    // mécanique propre à chaque boss
    if(ph>=2&&e.mc<=0)bossMech(e,mech,ph,ang);
    if(ph>=2&&e.chg<=0){e.st='wind';e.stT=.9;e.aim=ang;e.cc=ph>=3?(ph===4?2:1):0;e.chg=(ph===2?5.5:ph===3?4.4:3.8)*MAP.boss.chgCd/ag}}
  else if(e.st==='wind'){e.stT-=dt;e.aim+=angDiff(ang,e.aim)*dt*1.4;e.ex=1.4;if(e.stT<=0){e.st='charge';e.stT=.62}}
  else if(e.st==='charge'){e.stT-=dt;e.mx=Math.cos(e.aim)*640;e.my=Math.sin(e.aim)*640;
    if(e.stT<=0||e.bump){e.st='rest';e.stT=1.0;if(e.bump){shake(14);ring2(e,14,0,200)}
      // charges multiples : on enchaîne sans repos
      if(e.cc>0){e.cc--;e.st='wind';e.stT=.6;e.aim=ang}}
    if(Math.random()<dt*30)spark(e.x,e.y,2,'#b98aff',60,.6)}
  else if(e.st==='rest'){e.stT-=dt;if(e.stT<=0){e.st='walk'}}
  if(e.st==='charge'){e.vx=e.mx;e.vy=e.my}}
// mécaniques uniques : Kage = murs d'orbes ; Tengu = téléportation + plumes ; Oni = piliers de braise
function bossMech(e,mech,ph,ang){
  const ag=DG.ag;
  if(mech==='kage'){e.mc=(ph===2?9:ph===3?7.5:6.5)/ag;
    // mur d'orbes : une ligne qui traverse l'aire, avec une brèche à franchir
    const vert=Math.random()<.5,gap=rnd(.2,.8),gw=ph>=3?150:180,sp=118*DG.ps,fromA=Math.random()<.5;
    if(vert){const n=Math.floor(A.h/46);for(let i=0;i<=n;i++){const y=A.y+20+i*(A.h-40)/n;if(Math.abs((y-A.y)/A.h-gap)*A.h<gw/2)continue;SH.push({x:fromA?A.x+4:A.x+A.w-4,y,vx:fromA?sp:-sp,vy:0,r:8,l:11,c:'#e8c8ff'})}}
    else{const n=Math.floor(A.w/46);for(let i=0;i<=n;i++){const x=A.x+20+i*(A.w-40)/n;if(Math.abs((x-A.x)/A.w-gap)*A.w<gw/2)continue;SH.push({x,y:fromA?A.y+4:A.y+A.h-4,vx:0,vy:fromA?sp:-sp,r:8,l:11,c:'#e8c8ff'})}}
    AU.orb();toast('Mur d\'ombre','trouve la brèche','#e8c8ff')}
  else if(mech==='tengu'){e.mc=(ph===2?7:ph===3?6:5)/ag;
    // disparaît, réapparaît dans le dos du joueur et lâche un éventail de plumes
    spark(e.x,e.y,24,'#8affc0',200,.6,2.6);ring(e.x,e.y,120,'140,255,190',.4,3,true);
    let nx,ny,t=0;do{const a=rnd(TAU);nx=clamp(P.x+Math.cos(a)*rnd(200,300),A.x+50,A.x+A.w-50);ny=clamp(P.y+Math.sin(a)*rnd(200,300),A.y+50,A.y+A.h-50);t++}
    while(t<20&&OBS.some(b=>nx>b.x-50&&nx<b.x+b.w+50&&ny>b.y-50&&ny<b.y+b.h+50));
    e.x=nx;e.y=ny;e.vx=e.vy=0;e.inv=.5;spark(nx,ny,24,'#8affc0',200,.6,2.6);ring(nx,ny,120,'140,255,190',.4,3,true);
    fan(e,Math.atan2(P.y-ny,P.x-nx),ph===2?7:11,.2,215,'#8affc0')}
  else{e.mc=(ph===2?6.5:ph===3?5.5:4.6)/ag;
    // piliers de braise : sceaux armés sur la position du joueur, puis sur ses côtés
    const n=ph===2?3:ph===3?5:7;for(let i=0;i<n;i++){const a=i?rnd(TAU):0,r=i?rnd(70,190):0;mine(clamp(P.x+Math.cos(a)*r+P.vx*.4,A.x+30,A.x+A.w-30),clamp(P.y+Math.sin(a)*r+P.vy*.4,A.y+30,A.y+A.h-30),1.1,3.2,10)}
    shake(6);toast('Piliers de braise','','#ff9a6a')}}

/* ---------- Lumière : dégâts & lanternes ---------- */
function ignite(l){if(l.lit>=1)return;l.lit=1;l.charge=1;AU.ignite();ring(l.x,l.y,ST.lanR,'255,200,120',.8,3,true);spark(l.x,l.y,30,'#ffd58a',160,1,2.6);shake(5);
  const n=LANT.filter(q=>q.lit>=1).length;toast('Lanterne éveillée',n+' / 6','#ffd58a');
  if(n===6&&!S.allLit){S.allLit=true;if(!SV.sanct){SV.sanct=true;save()}ST.maxHp++;P.hp=Math.min(ST.maxHp,P.hp+2);toast('Sanctuaire complet','+1 PV maximum et soin','#ffe9b8');ring(640,365,700,'255,230,170',1.4,6,true)}}
function lightStep(dt){
  const dim=S.dim,R=ST.beamRange*dim,half=ST.beamAng;
  for(const e of E)e.lit=0;
  if(S.mode!=='play'||P.dead){S.wp.length=0;return}
  const gm=(1+Math.min(.6,ST.hoard*S.embers))*(ST.rage?1+.05*S.rageN:1);
  P.critT-=dt;if(P.critT<=0){P.critT=.3;P.critOn=ST.crit>0&&Math.random()<ST.crit}
  const cm=P.critOn?ST.critMul:1;
  // feux follets
  S.wp.length=ST.wisps;
  for(let i=0;i<ST.wisps;i++){const a=S.t*2.6+i*TAU/ST.wisps;const w=S.wp[i]||(S.wp[i]={x:0,y:0});w.x=P.x+Math.cos(a)*58;w.y=P.y+Math.sin(a)*58;
    for(const e of E){if(e.spawn>0)continue;if(Math.hypot(e.x-w.x,e.y-w.y)<26+e.r){e.lit=1;damage(e,26*dt*(ST.wispShots?2:1)*gm);if(ST.burnOn)e.burn=Math.max(e.burn,2)}}
    if(ST.wispShots)for(const o of SH)if(Math.hypot(o.x-w.x,o.y-w.y)<24){o.dead=true;spark(o.x,o.y,6,'#9fe8ff',100,.4,2)}}
  // halo
  for(const e of E){if(e.spawn>0)continue;
    if(dist(e,P)<ST.haloR*dim*.95+e.r){e.lit=1;damage(e,ST.haloDps*dt*gm)}
    for(const l of LANT)if(l.lit>=1&&Math.hypot(e.x-l.x,e.y-l.y)<ST.lanR+e.r){e.lit=1;damage(e,ST.lanDps*dt*gm);
      if(ST.burnOn&&Math.random()<dt*.8)e.burn=2}}
  for(const z of ZN){for(const e of E){if(e.spawn<=0&&Math.hypot(e.x-z.x,e.y-z.y)<z.r+e.r){e.lit=1;damage(e,z.dps*dt);if(z.kind==='fire')e.burn=Math.max(e.burn,2)}}}
  // faisceau
  if(P.firing){
    for(const b of ST.beams){const a=P.aim+b;
      for(const e of E){if(e.spawn>0)continue;const d=dist(e,P);if(d>R+e.r)continue;
        const tol=half+Math.atan(e.r/Math.max(d,1))*.7;if(Math.abs(angDiff(Math.atan2(e.y-P.y,e.x-P.x),a))>tol)continue;
        if(!los(P.x,P.y,e.x,e.y))continue;
        e.lit=1;damage(e,ST.beamDps*ST.beamMul*dt*gm*cm*(ST.exec&&e.hp<e.mhp*.35?1+.3*ST.exec:1));if(P.critOn&&Math.random()<dt*14)spark(e.x,e.y,2,'#fff6c8',150,.35,2.6);if(ST.burnOn)e.burn=Math.max(e.burn,3);
        if(Math.random()<dt*10)spark(e.x+rnd(-e.r,e.r)*.6,e.y+rnd(-e.r,e.r)*.6,1,'#fff2c8',70,.35,1.8)}
      for(const o of SH){const d=dist(o,P);if(d>R)continue;
        if(Math.abs(angDiff(Math.atan2(o.y-P.y,o.x-P.x),a))<half&&los(P.x,P.y,o.x,o.y)){o.dead=true;spark(o.x,o.y,8,'#fff2c8',110,.4,2)}}
      for(const l of LANT)if(l.lit<1){const d=Math.hypot(l.x-P.x,l.y-P.y);
        if(d<R&&Math.abs(angDiff(Math.atan2(l.y-P.y,l.x-P.x),a))<half+.1&&los(P.x,P.y,l.x,l.y,l.id)){l.charge+=dt*.85;l.seen=.2;
          if(Math.random()<dt*12)spark(l.x+rnd(-8,8),l.y+rnd(-8,8),1,'#ffd58a',50,.5,2);if(l.charge>=1)ignite(l)}}}}
  for(const l of LANT)if(l.lit<1){if(l.seen>0)l.seen-=dt;else l.charge=Math.max(0,l.charge-dt*.25)}
  // veilleurs de pierre
  if(ST.lanZap)for(const l of LANT){if(l.lit<1)continue;l.zap-=dt;if(l.zap>0)continue;
    let best=null,bd=ST.lanR*1.35;for(const e of E)if(e.spawn<=0){const d=Math.hypot(e.x-l.x,e.y-l.y);if(d<bd&&los(l.x,l.y,e.x,e.y,l.id)){bd=d;best=e}}
    if(best){l.zap=1.1;damage(best,30,true);best.lit=1;RG.push({x:l.x,y:l.y,x2:best.x,y2:best.y,t:0,m:.18,c:'255,230,170',line:true});AU.zap()}else l.zap=.25}}

/* ---------- Mises à jour ---------- */
function updatePlayer(dt){
  const p=P;
  const iv=moveInput();let ix=iv.x,iy=iv.y;
  const il=Math.hypot(ix,iy);if(il){ix/=il;iy/=il}
  if(S.cam3){const lk=document.pointerLockElement===cv;if(!lk)S.yaw+=(mouse.nx*1.9+((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0))*2.2)*dt*(Math.abs(mouse.nx)>.12||keys.ArrowLeft||keys.ArrowRight?1:0);p.aim=S.yaw}
  else p.aim=Math.atan2(mouse.y-p.y,mouse.x-p.x);p.firing=mouse.down&&!p.dead;
  const sp=ST.speed*(p.firing?ST.fireSlow:1);
  if(ST.regen&&!p.dead&&p.hp<ST.maxHp){p.regenT+=dt;if(p.regenT>=45/ST.regen){p.regenT=0;p.hp++;toast('Cœur battant','+1 PV','#9be6a8')}}
  if(p.dashT>0){p.dashT-=dt;p.x+=p.dvx*dt;p.y+=p.dvy*dt;
    if(p.dashT<=0&&ST.dashBlast){ring(p.x,p.y,135,'255,232,180',.4,4,true);spark(p.x,p.y,22,'#ffe9b0',240,.5,2.6);shake(6);
      for(const o of E)if(o.spawn<=0&&dist(o,p)<135+o.r){damage(o,40,true);o.lit=1;if(o.type!=='boss')o.stun=.35}
      for(const o of SH)if(dist(o,p)<135)o.dead=true}
    if(Math.random()<.9)PT.push({x:p.x,y:p.y,vx:0,vy:0,l:.3,m:.3,s:9,c:'#ffe2a8',d:3,g:0});
    if(ST.dashFire&&((p.fireT=(p.fireT||0)-dt)<=0)){p.fireT=.035;const L=ST.dashFire>1?4.5:2.2;ZN.push({x:p.x,y:p.y,r:26,l:L,m:L,dps:26,c:'255,150,70',kind:'fire'})}
    pushOut(p,p.r)}
  else{p.vx=lerp(p.vx,ix*sp,Math.min(1,dt*(il?13:9)));p.vy=lerp(p.vy,iy*sp,Math.min(1,dt*(il?13:9)));
    p.x+=p.vx*dt;p.y+=p.vy*dt;pushOut(p,p.r)}
  if(p.inv>0)p.inv-=dt;if(p.pulseCd>0)p.pulseCd-=dt;if(p.autoT>0)p.autoT-=dt;
  if(p.dashCh<ST.dashMax){p.dashRec+=dt;if(p.dashRec>=ST.dashCd){p.dashRec=0;p.dashCh++}}else p.dashRec=0;
  // queue de renard
  let px=p.x,py=p.y;for(let i=0;i<p.tail.length;i++){const t=p.tail[i];const k=Math.min(1,dt*(22-i*1.6));t.x=lerp(t.x,px,k);t.y=lerp(t.y,py,k);px=t.x;py=t.y}
  p.flick+=dt;if(Math.random()<dt*14)PT.push({x:p.x+rnd(-8,8),y:p.y+rnd(-8,8),vx:rnd(-20,20),vy:rnd(-30,-6),l:.8,m:.8,s:1.8,c:'#ffe2a8',d:1.5,g:0})}
function updateShots(dt){
  for(const o of SH){
    if(o.hom){const a=Math.atan2(o.vy,o.vx),sp=Math.hypot(o.vx,o.vy),t=Math.atan2(P.y-o.y,P.x-o.x),d=angDiff(t,a),na=a+clamp(d,-o.hom*dt,o.hom*dt);o.vx=Math.cos(na)*sp;o.vy=Math.sin(na)*sp}
    o.x+=o.vx*dt;o.y+=o.vy*dt;o.l-=dt;if(o.l<=0){o.dead=true;if(o.burst&&o.arm<=0&&S.mode==='play')ring2(o,o.burst,rnd(TAU),140,'#ffc04a')}
    if(o.arm>0){o.arm-=dt;if(o.arm>0){o.l+=0;continue}}
    if(o.x<A.x||o.x>A.x+A.w||o.y<A.y||o.y>A.y+A.h)o.dead=true;
    if(!o.mine)for(const b of OBS)if(o.x>b.x&&o.x<b.x+b.w&&o.y>b.y&&o.y<b.y+b.h)o.dead=true;
    if(!o.dead&&S.mode==='play'&&dist(o,P)<o.r+P.r*.8){if(P.inv<=0){hurtPlayer(1,o);o.dead=true;if(o.mine&&o.burst)ring2(o,o.burst,rnd(TAU),140,'#ffc04a')}}
    if(o.dead)spark(o.x,o.y,5,o.c,80,.35,2)}
  SH=SH.filter(o=>!o.dead)}
function updatePickups(dt){
  for(const k of PK){k.l-=dt;const d=dist(k,P);
    const mr=150*ST.magnet;if(d<mr&&!P.dead){const a=Math.atan2(P.y-k.y,P.x-k.x),f=(1-d/mr)*1100+140;k.vx+=Math.cos(a)*f*dt;k.vy+=Math.sin(a)*f*dt}
    k.vx-=k.vx*Math.min(1,dt*3);k.vy-=k.vy*Math.min(1,dt*3);k.x+=k.vx*dt;k.y+=k.vy*dt;
    if(d<P.r+10&&!P.dead){k.dead=true;
      if(k.k==='e'){S.embers++;S.earned++;AU.pickup();spark(P.x,P.y,4,'#ffd58a',70,.4,1.8)}
      else if(P.hp<ST.maxHp){P.hp++;toast('Âme recueillie','+1 PV','#9be6a8');AU.ignite();ring(P.x,P.y,90,'160,255,190',.5,3)}else S.embers+=3}
    if(k.l<=0)k.dead=true}
  PK=PK.filter(k=>!k.dead)}
function updateFx(dt){
  for(const q of PT){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx-=q.vx*Math.min(1,dt*q.d);q.vy-=q.vy*Math.min(1,dt*q.d);q.vy+=q.g*dt;q.l-=dt}
  PT=PT.filter(q=>q.l>0);
  for(const r of RG){r.t+=dt}RG=RG.filter(r=>r.t<r.m);
  for(const f of FL){f.t+=dt}FL=FL.filter(f=>f.t<f.m);
  for(const z of ZN){z.l-=dt;if(Math.random()<dt*10)PT.push({x:z.x+rnd(-z.r,z.r)*.7,y:z.y+rnd(-z.r,z.r)*.7,vx:rnd(-10,10),vy:-rnd(20,60),l:.6,m:.6,s:2.2,c:z.kind==='fire'?'#ff9a4a':'#ffe9b0',d:1,g:0})}
  ZN=ZN.filter(z=>z.l>0);
  for(const p of PETAL){p.y+=p.sp*dt*p.z;p.x+=(Math.sin(S.t*.7+p.ph)*16+22)*dt*p.z;p.ph+=dt;if(p.y>H+10){p.y=-10;p.x=rnd(W)}if(p.x>W+10)p.x=-10}
  if(S.shake>0)S.shake=Math.max(0,S.shake-dt*40);if(S.flash>0)S.flash-=dt*1.4;
  for(const t of S.toasts)t.t+=dt;S.toasts=S.toasts.filter(t=>t.t<3.6);
  if(S.banner){S.banner.t+=dt;if(S.banner.t>S.banner.dur)S.banner=null}}
function separate(){
  for(let i=0;i<E.length;i++){const a=E[i];if(a.spawn>0||a.wander)continue;
    for(let j=i+1;j<E.length;j++){const b=E[j];if(b.spawn>0||b.wander)continue;
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),m=a.r+b.r;
      if(d<m&&d>.01){const f=(m-d)/d*.5,wa=b.r/(a.r+b.r),wb=a.r/(a.r+b.r);
        if(a.type!=='boss'){a.x-=dx*f*wa*2;a.y-=dy*f*wa*2}if(b.type!=='boss'){b.x+=dx*f*wb*2;b.y+=dy*f*wb*2}}}}}
function dashHits(){
  if(P.dashT<=0||!ST.dashDmg)return;
  for(const e of E){if(e.spawn>0||P.dashHit[e.id||(e.id=Math.random())])continue;if(dist(e,P)<e.r+P.r+8){P.dashHit[e.id]=1;damage(e,ST.dashDmg,true);e.lit=1;e.stun=.3}}}

/* ---------- Boucle de manche ---------- */
function startRun(){
  for(const k in owned)delete owned[k];synFound={};S.stage=1;S.kills=0;S.embers=0;S.earned=0;S.runT=0;S.allLit=false;S.win=false;S.healCount=0;S.dim=1;S.wp.length=0;S.rageN=0;S.rageT=0;S.combo=0;S.tier=0;AU.tier=0;S.comboBeat=0;
  DG=DANGER[CFG.danger];MK.keep=[];
  if(MAP!==MAPS[CFG.map])loadMap(MAPS[CFG.map]);
  P.phoenixUsed=false;P.dead=false;P.shield=false;P.regenT=0;P.critT=0;P.critOn=false;
  if(SV.lv.bless){const pool=UP.filter(u=>u.r===1);owned[pick(pool).id]=1}
  recompute();Object.assign(P,{x:640,y:365,vx:0,vy:0,hp:ST.maxHp,inv:1,dashCh:ST.dashMax,dashRec:0,pulseCd:0,dashT:0});
  for(const t of P.tail){t.x=P.x;t.y=P.y}
  const lan0=(SV.lv.lan||0)+BUILDS[CFG.build].lan;
  LANT.forEach((l,i)=>{l.lit=i<lan0?1:0;l.charge=l.lit;l.zap=0});
  E=[];SH=[];PK=[];ZN=[];RG=[];FL=[];S.toasts=[];S.tut=0;
  startStage(1)}
function startStage(n){
  S.stage=n;S.stT=0;S.tideT=0;AU.theme(CFG.map,n===LAST);E=E.filter(e=>false);SH=[];ZN=ZN.filter(z=>z.m>100);S.cleared=false;S.clearT=0;S.spawnT=1.2;S.queue=[];S.dim=1;
  P.shield=ST.shield>0;
  if(n===LAST)S.queue=['boss'];
  else{
    // budget de menace : on achète des ombres au hasard parmi celles débloquées
    let bud=(13+8.5*n+.4*n*n)*DG.cnt*MAP.mod.cnt;
    const pool=Object.keys(COST).filter(k=>UNL[k]<=n);
    while(bud>.9){
      const ok=pool.filter(k=>COST[k]<=bud+.9);if(!ok.length)break;
      const wt=ok.map(k=>WGT[k]*(MAP.w[k]||1));let x=Math.random()*wt.reduce((a,b)=>a+b,0),i=0;
      for(;i<ok.length-1;i++){x-=wt[i];if(x<=0)break}
      S.queue.push(ok[i]);bud-=COST[ok[i]]}
    for(let i=S.queue.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[S.queue[i],S.queue[j]]=[S.queue[j],S.queue[i]]}}
  S.total=S.queue.length;S.boss=n===LAST;
  banner(KAN[n-1]+'　'+MAP.names[n-1],n===LAST?'éclaire-le jusqu\'à l\'aube':'étage '+n+' sur '+LAST,3);
  S.mode='play';show(null);P.inv=Math.max(P.inv,1)}
function directorStep(dt){
  const cap=12+Math.round(2*S.stage)+4*CFG.danger;
  S.spawnT-=dt;
  if(S.queue.length&&E.filter(e=>!e.wander).length<cap&&S.spawnT<=0){
    const t=S.queue.shift();
    if(t==='boss'){const b=spawnEnemy('boss',640,150,{spawn:1.6});b.cd=2.5;ring(640,150,300,'200,140,255',1.4,5,true);shake(10);AU.pulse()}
    else{const s=freeSpot(360);spawnEnemy(t,s.x,s.y)}
    S.spawnT=rnd(.3,.8)/(1+.15*CFG.danger)}
  // marée : si l'étage s'éternise, la nuit envoie des renforts (empêche de kiter sans fin)
  S.stT+=dt;S.tideT-=dt;
  if(!S.boss&&S.stT>32&&S.tideT<=0&&!S.queue.length&&E.filter(e=>!e.wander).length<cap){S.tideT=Math.max(5,10-CFG.danger);
    for(let i=0;i<2+(CFG.danger>>1);i++){const sp=freeSpot(300);spawnEnemy(Math.random()<.35&&S.stage>=2?'tireur':'rodeur',sp.x,sp.y)}toast('La nuit s\'épaissit','des renforts approchent','#e8c8ff')}
  if(!S.queue.length&&!E.some(e=>!e.wander&&!e.dead)&&!S.cleared&&!P.dead){S.cleared=true;S.clearT=0;
    if(S.boss)banner('L\'aube se lève','',3);else banner('Les ombres reculent','',2.2);AU.ignite()}
  if(S.cleared){S.clearT+=dt;if(S.clearT>(S.boss?3.2:1.9))endStage()}}
function endStage(){
  S.cleared=false;
  if(S.boss){finishRun(true);return}
  P.hp=Math.min(ST.maxHp,P.hp+1);
  openCards()}
function cardPool(){
  const stage=S.stage,w=[RAR[0].w,RAR[1].w+stage*2,RAR[2].w+stage*1.5];
  const avail=UP.filter(u=>(owned[u.id]||0)<u.max),out=[];let leg=false;
  for(let n=0;n<3&&avail.length;n++){
    const wt=avail.map(u=>w[u.r]*((u.r===2&&leg)?0:1));let tot=wt.reduce((a,b)=>a+b,0),x=Math.random()*tot,i=0;
    for(;i<avail.length;i++){x-=wt[i];if(x<=0)break}i=Math.min(i,avail.length-1);
    const u=avail.splice(i,1)[0];if(u.r===2)leg=true;out.push(u)}
  return out}
let CARDS=[];
function openCards(){
  CARDS=cardPool();S.mode='cards';mouse.down=false;
  const row=$('cardRow');row.innerHTML='';
  CARDS.forEach((u,i)=>{
    const r=RAR[u.r],el=document.createElement('div');el.className='card'+(u.r===2?' leg':'');
    el.style.setProperty('--rc',r.c);el.style.setProperty('--i',i);
    const have=owned[u.id]||0;
    const syn=SYN.filter(y=>y.need.includes(u.id)&&!synFound[y.id]&&y.need.every(id=>id===u.id||owned[id]));
    el.innerHTML='<div class="nb">'+(i+1)+'</div>'+(have?'<div class="st">'+have+' / '+u.max+'</div>':'')+
      '<div class="rar">'+r.n+'</div><div class="ico">'+iconSVG(u,r.c)+'</div><div class="nm">'+u.n+'</div><div class="ds">'+u.d+
      (syn.length?'<br><span class="syn">✦ Quelque chose s\'éveille…</span>':'')+'</div><div class="tg">'+T[u.t]+'</div>';
    el.onclick=()=>pickCard(i);row.appendChild(el)});
  $('cardsH').textContent=S.stage>=6?'La dernière flamme':'Une flamme t\'est offerte';
  show('cards');AU.card()}
function pickCard(i){
  if(S.mode!=='cards'||!CARDS[i])return;const u=CARDS[i];AU.card();
  owned[u.id]=(owned[u.id]||0)+1;const old=ST.maxHp;recompute();
  if(ST.maxHp>old)P.hp=Math.min(ST.maxHp,P.hp+(ST.maxHp-old));
  P.dashCh=Math.min(P.dashCh,ST.dashMax);
  openMarket()}
function finishRun(win){
  S.win=win;S.mode='end';mouse.down=false;E=[];SH=[];S.wp.length=0;const prevBest=SV.best;
  const mult=1+.4*CFG.danger;
  S.gain=Math.floor((Math.floor(S.earned*.6)+S.stage*5+(win?100:0))*mult);SV.embers+=S.gain;SV.runs++;
  SV.best=Math.max(SV.best,win?LAST+1:S.stage);SV.mbest[MAP.id]=Math.max(SV.mbest[MAP.id]||0,win?LAST+1:S.stage);
  if(win){SV.wins++;SV.dmax=Math.max(SV.dmax||0,Math.min(DANGER.length-1,CFG.danger+1))}
  save();
  $('endH').innerHTML=(win?'L\'aube':'La lanterne s\'éteint')+(!win&&S.stage>prevBest?'<span class="badge">RECORD</span>':'');
  $('endL').textContent=win?MAP.boss.n.charAt(0)+MAP.boss.n.slice(1).toLowerCase()+' se dissout dans la lumière. '+MAP.n+' respire.':'Les ombres se referment… mais une braise reste.';
  const m=Math.floor(S.runT/60),s2=String(Math.floor(S.runT%60)).padStart(2,'0'),ids=Object.keys(owned),nitems=ids.reduce((a,id)=>a+owned[id],0),nsyn=SYN.filter(y=>synFound[y.id]).length;
  $('endS').innerHTML='<div><b>'+(win?LAST:S.stage)+' / '+LAST+'</b>étage</div><div><b>'+S.kills+'</b>ombres</div><div><b>'+m+':'+s2+'</b>durée</div><div><b>'+S.earned+'</b>braises récoltées</div><div><b>'+nitems+'</b>flammes · '+nsyn+' synergie'+(nsyn>1?'s':'')+'</div><div><b>+'+S.gain+'</b>braises gagnées ×'+(1+.25*CFG.danger).toString().replace('.',',')+'</div>';
  $('endC').innerHTML='<span class="chip">'+MAP.n+'</span><span class="chip">'+BUILDS[CFG.build].n+'</span><span class="chip">'+DANGER[CFG.danger].n+'</span>'+
    (ids.map(id=>{const u=UPI[id];return'<span class="chip '+(u.r===2?'leg':u.r===1?'rare':'')+'" title="'+u.d+'">'+u.n+(owned[id]>1?' ×'+owned[id]:'')+'</span>'}).join('')||'<span class="sm">aucune flamme</span>');
  $('endSyn').innerHTML=SYN.filter(y=>synFound[y.id]).map(y=>'<span class="chip leg" title="'+y.d+'">✦ '+y.n+'</span>').join('')||'<span class="sm">aucune synergie cette fois</span>';
  show('end')}
function setPause(on){if(on&&S.mode==='play'){S.mode='pause';mouse.down=false;renderPause();show('pause')}else if(!on&&S.mode==='pause'){S.mode='play';show(null);if(S.cam3){try{const r=cv.requestPointerLock&&cv.requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(_){}}}}

function renderPause(){
  const ids=Object.keys(owned);
  $('pauseOwn').innerHTML=ids.map(id=>{const u=UPI[id];return'<div style="--rc:'+RAR[u.r].c+'"><b>'+u.n+(owned[id]>1?' ×'+owned[id]:'')+'</b> — '+u.d+'</div>'}).join('')||'<span class="sm">Aucune flamme pour l\'instant.</span>'}
function update(dtRaw){
  S.t+=dtRaw;
  if(S.mode==='title'||S.mode==='cards'||S.mode==='end'||S.mode==='pause'||S.mode==='setup'||S.mode==='market'){
    if(S.mode==='title'||S.mode==='end'||S.mode==='cards'||S.mode==='setup'||S.mode==='market')attract(dtRaw);
    beatTick();AU.inten=S.mode==='title'?.1:.15;AU.update(dtRaw,false);return}
  if(S.perfT>0)S.perfT-=dtRaw;
  if(S.hit>0){S.hit-=dtRaw;updateFx(dtRaw*.2);return}
  if(S.slowT>0){S.slowT-=dtRaw;if(S.slowT<=0)S.slow=1}
  const dt=dtRaw*S.slow;S.runT+=dt;
  if(P.dead){S.deadT+=dtRaw;if(S.deadT>2.3)finishRun(false)}
  if(S.rageT>0){S.rageT-=dt;if(S.rageT<=0)S.rageN=0}
  beatTick();updatePlayer(dt);dashHits();lightStep(dt);
  for(const l of LANT)l.lit=l.lit>=1?1:l.lit;
  for(const e of E)updateEnemy(e,dt);
  separate();E=E.filter(e=>!e.dead);
  updateShots(dt);updatePickups(dt);updateFx(dt);
  if(!P.dead)directorStep(dt);
  let alive=0;for(const e of E)if(e.spawn<=0)alive++;
  AU.inten=clamp(alive/12+(S.boss?.5:0),0,1);AU.update(dtRaw,P.firing&&!P.dead)}
// ambiance du menu : yeux dans le noir, lanterne qui suit la souris
function attract(dt){
  if(S.mode==='title'||S.mode==='end'||S.mode==='setup'){
    if(!E.length){LANT.forEach((l,i)=>{l.lit=i%2?1:0.0;l.charge=l.lit});for(let i=0;i<9;i++){const s=freeSpot(100);spawnEnemy('rodeur',s.x,s.y,{spawn:0,wander:true})}}
    P.x=lerp(P.x,clamp(mouse.x,A.x+20,A.x+A.w-20),Math.min(1,dt*3));P.y=lerp(P.y,clamp(mouse.y,A.y+20,A.y+A.h-20),Math.min(1,dt*3));pushOut(P,P.r);
    P.aim+=dt*.4;P.firing=false;P.dead=false;P.inv=0;
    let px=P.x,py=P.y;for(let i=0;i<P.tail.length;i++){const t=P.tail[i];const k=Math.min(1,dt*(22-i*1.6));t.x=lerp(t.x,px,k);t.y=lerp(t.y,py,k);px=t.x;py=t.y}
    for(const e of E){e.lit=0;if(dist(e,P)<ST.haloR+e.r){e.lit=1;const a=Math.atan2(e.y-P.y,e.x-P.x);e.kx+=Math.cos(a)*400*dt;e.ky+=Math.sin(a)*400*dt}
      e.t+=dt;e.vx=Math.cos(e.seed+e.t*.3)*40;e.vy=Math.sin(e.seed*1.3+e.t*.25)*40;e.x+=(e.vx+e.kx)*dt;e.y+=(e.vy+e.ky)*dt;e.kx*=.92;e.ky*=.92;pushOut(e,e.r)}}
  updateFx(dt)}

/* ---------- HUD ---------- */
function flamePath(c,x,y,s){c.beginPath();c.moveTo(x,y-15*s);c.bezierCurveTo(x+4*s,y-8*s,x+13*s,y-1*s,x+10*s,y+8*s);c.bezierCurveTo(x+7*s,y+16*s,x-7*s,y+16*s,x-10*s,y+8*s);
  c.bezierCurveTo(x-13*s,y-1*s,x-3*s,y-6*s,x,y-15*s);c.closePath()}
function ls(v){try{g.letterSpacing=v+'px'}catch(e){}}
function rrect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
// pictogrammes par type d'amélioration (HUD)
function glyph(c,t,x,y,s,col){
  c.save();c.strokeStyle=col;c.fillStyle=col;c.lineWidth=Math.max(1.3,s*.16);c.lineCap='round';c.lineJoin='round';
  if(t==='BEAM'){c.globalAlpha=.35;c.beginPath();c.moveTo(x-s,y);c.lineTo(x+s,y-s*.75);c.lineTo(x+s,y+s*.75);c.closePath();c.fill();c.globalAlpha=1;c.beginPath();c.arc(x-s,y,s*.2,0,TAU);c.fill()}
  else if(t==='PULSE'){c.beginPath();c.arc(x,y,s*.25,0,TAU);c.fill();c.beginPath();c.arc(x,y,s*.62,0,TAU);c.stroke();c.globalAlpha=.55;c.beginPath();c.arc(x,y,s*1,0,TAU);c.stroke()}
  else if(t==='DASH'){c.beginPath();c.moveTo(x-s*.9,y-s*.6);c.lineTo(x-s*.2,y);c.lineTo(x-s*.9,y+s*.6);c.moveTo(x,y-s*.6);c.lineTo(x+s*.7,y);c.lineTo(x,y+s*.6);c.stroke()}
  else if(t==='FIRE'){flamePath(c,x,y+s*.1,s/13);c.globalAlpha=.4;c.fill();c.globalAlpha=1;c.stroke()}
  else if(t==='LIFE'){c.beginPath();c.moveTo(x-s*.7,y);c.lineTo(x+s*.7,y);c.moveTo(x,y-s*.7);c.lineTo(x,y+s*.7);c.stroke()}
  else{c.beginPath();c.moveTo(x,y-s*.9);c.lineTo(x+s*.75,y-s*.5);c.lineTo(x+s*.6,y+s*.35);c.lineTo(x,y+s*.95);c.lineTo(x-s*.6,y+s*.35);c.lineTo(x-s*.75,y-s*.5);c.closePath();c.globalAlpha=.3;c.fill();c.globalAlpha=1;c.stroke()}
  c.restore()}
function wrapTxt(c,txt,maxW){const out=[];let cur='';for(const w of String(txt).split(' ')){const t=cur?cur+' '+w:w;if(c.measureText(t).width>maxW&&cur){out.push(cur);cur=w}else cur=t}if(cur)out.push(cur);return out}
function pill(c,x,y,txt,col,prog){c.font='italic 14px Georgia,serif';const w=c.measureText(txt).width+22;
  c.fillStyle='rgba(8,6,18,.72)';rrect(c,x,y-12,w,24,12);c.fill();c.strokeStyle=col;c.lineWidth=1.4;c.stroke();
  if(prog!==undefined){c.save();rrect(c,x,y-12,w,24,12);c.clip();c.globalAlpha=.28;c.fillStyle=col;c.fillRect(x,y-12,w*clamp(prog,0,1),24);c.restore()}
  c.fillStyle=col;c.textAlign='left';c.fillText(txt,x+11,y+1);return w+8}
let hudEm=0,hudEmT=0;
function hud(){
  const c=g;c.setTransform(SC,0,0,SC,0,0);c.textBaseline='middle';
  if(S.mode==='title'||S.mode==='end')return;
  // voiles de lisibilité haut et bas
  let gr=c.createLinearGradient(0,0,0,88);gr.addColorStop(0,'rgba(4,3,12,.8)');gr.addColorStop(1,'rgba(4,3,12,0)');c.fillStyle=gr;c.fillRect(0,0,W,88);
  gr=c.createLinearGradient(0,H-74,0,H);gr.addColorStop(0,'rgba(4,3,12,0)');gr.addColorStop(1,'rgba(4,3,12,.82)');c.fillStyle=gr;c.fillRect(0,H-74,W,74);
  // PV (clignotent quand il n'en reste qu'un)
  const low=P.hp<=1&&!P.dead;
  for(let i=0;i<ST.maxHp;i++){const x=34+i*30,y=32,full=i<P.hp,f=1+(low?.14:.07)*Math.sin(S.t*(low?14:8)+i);
    flamePath(c,x,y,.92*(full?f:1));
    if(full){const gr=c.createLinearGradient(0,y-15,0,y+15);gr.addColorStop(0,'#fff3c4');gr.addColorStop(.5,low?'#ff7a5a':'#ffb04a');gr.addColorStop(1,'#ff5e3a');c.fillStyle=gr;c.shadowColor=low?'#ff4a3a':'#ff9a40';c.shadowBlur=14;c.fill();c.shadowBlur=0}
    else{c.strokeStyle='rgba(255,213,138,.45)';c.lineWidth=1.5;c.stroke();c.fillStyle='rgba(255,213,138,.06)';c.fill()}}
  // lanternes de pierre allumées (6 pastilles)
  const nl=LANT.filter(l=>l.lit>=1).length;
  for(let i=0;i<6;i++){const l=LANT[i],x=40+i*21,y=62,on=l.lit>=1,p=clamp(l.lit||0,0,1);
    c.lineWidth=1.4;c.strokeStyle=on?'#ffe3a0':'rgba(255,213,138,.5)';rrect(c,x-5,y-7,10,14,3);
    if(on){c.fillStyle='#ffd58a';c.shadowColor='#ffb050';c.shadowBlur=10;c.fill();c.shadowBlur=0}
    else{c.fillStyle='rgba(255,213,138,.07)';c.fill();if(p>0){c.save();rrect(c,x-5,y-7,10,14,3);c.clip();c.fillStyle='rgba(255,213,138,.7)';c.fillRect(x-5,y+7-14*p,10,14*p);c.restore()}}
    c.stroke()}
  c.textAlign='left';c.font='italic 14px Georgia,serif';c.fillStyle=nl===6?'#ffe3a0':'rgba(243,233,210,.85)';c.fillText(nl+' / 6',40+6*21+4,62);
  // braises
  if(S.embers!==hudEm){if(S.embers>hudEm)hudEmT=.35;hudEm=S.embers}hudEmT=Math.max(0,hudEmT-.016);
  const pop=1+hudEmT*.6;c.save();c.translate(W-50,32);c.scale(pop,pop);c.textAlign='right';c.font='italic 28px Georgia,serif';ls(1);c.fillStyle=hudEmT>0?'#fff3c4':'#ffd58a';c.fillText(String(S.embers),0,0);ls(0);c.restore();
  c.shadowColor='#ffb050';c.shadowBlur=14;c.fillStyle='#ffd58a';c.beginPath();c.arc(W-30,32,6,0,TAU);c.fill();c.shadowBlur=0;c.fillStyle='#fff3c4';c.beginPath();c.arc(W-31.5,30.5,2,0,TAU);c.fill();
  // danger
  const dn=CFG.danger,dc=['#c9d8ff','#ffd58a','#ff9a5a','#ff5a6a','#d58aff'][dn];
  c.textAlign='right';c.font='italic 15px Georgia,serif';ls(1);c.fillStyle=dc;c.fillText(DANGER[dn].n+'  '+'◆'.repeat(dn+1)+'◇'.repeat(DANGER.length-1-dn),W-30,62);ls(0);
  // lieu, étage & progression
  c.textAlign='center';c.font='400 17px Georgia,serif';ls(5);c.fillStyle='rgba(243,233,210,.92)';
  c.fillText(KAN[S.stage-1]+'　'+MAP.names[S.stage-1].toUpperCase(),W/2,22);ls(0);
  const left=S.queue.length+E.filter(e=>!e.wander).length,prog=S.total?clamp(1-left/(S.total+(S.boss?0:2)),0,1):0;
  c.fillStyle='rgba(255,213,138,.18)';rrect(c,W/2-150,38,300,6,3);c.fill();
  const gb=c.createLinearGradient(W/2-150,0,W/2+150,0);gb.addColorStop(0,'#ff7a4a');gb.addColorStop(1,'#ffe3a0');c.fillStyle=gb;if(prog>0){rrect(c,W/2-150,38,Math.max(6,300*prog),6,3);c.fill()}
  c.font='italic 13px Georgia,serif';ls(2);c.fillStyle='rgba(243,233,210,.75)';
  c.fillText((S.cleared?'étage purifié':(S.boss?'combat du gardien':left+' ombre'+(left>1?'s':'')))+'  ·  '+MAP.n,W/2,58);ls(0);
  // boss
  const bs=E.find(e=>e.type==='boss');
  if(bs&&bs.spawn<=0){const w=560,x=W/2-w/2,y=H-44;c.fillStyle='rgba(0,0,0,.6)';rrect(c,x-4,y-4,w+8,18,5);c.fill();
    c.fillStyle='rgba(120,60,200,.35)';c.fillRect(x,y,w,10);const gg=c.createLinearGradient(x,0,x+w,0);gg.addColorStop(0,'#8a4bd8');gg.addColorStop(1,'#ff8fb8');
    c.fillStyle=bs.inv>0?'#ffffff':gg;c.fillRect(x,y,w*clamp(bs.hp/bs.mhp,0,1),10);
    c.fillStyle='rgba(255,255,255,.55)';c.fillRect(x+w*.33-1,y-4,2,18);c.fillRect(x+w*.66-1,y-4,2,18);
    c.textAlign='center';c.font='italic 17px Georgia,serif';ls(5);c.fillStyle='#f0e4ff';c.shadowColor='#8a4bd8';c.shadowBlur=10;c.fillText(MAP.boss.n,W/2,y-17);c.shadowBlur=0;ls(0)}
  // capacités : esquive(s) et pulsation, touche affichée dessous
  const ay=H-42;
  const slot=(x,ready,part,t,label)=>{
    c.lineWidth=3;c.strokeStyle='rgba(255,213,138,.25)';c.beginPath();c.arc(x,ay,17,0,TAU);c.stroke();
    c.fillStyle=ready?'rgba(60,40,10,.75)':'rgba(8,6,18,.7)';c.beginPath();c.arc(x,ay,15,0,TAU);c.fill();
    c.strokeStyle=ready?'#ffe3a0':'rgba(255,213,138,.85)';c.beginPath();c.arc(x,ay,17,-Math.PI/2,-Math.PI/2+TAU*(ready?1:part));c.stroke();
    if(ready){c.shadowColor='#ffd58a';c.shadowBlur=14;c.beginPath();c.arc(x,ay,17,0,TAU);c.stroke();c.shadowBlur=0}
    glyph(c,t,x,ay,8,ready?'#fff3d0':'rgba(255,255,255,.4)');
    c.fillStyle='rgba(243,233,210,.8)';c.font='italic 12px Georgia,serif';c.textAlign='center';c.fillText(label,x,ay+28)};
  for(let i=0;i<ST.dashMax;i++)slot(44+i*50,i<P.dashCh,i===P.dashCh?P.dashRec/ST.dashCd:0,'DASH','Espace');
  const px=44+ST.dashMax*50,pr=P.pulseCd>0?1-P.pulseCd/ST.pulseCd:1;slot(px,pr>=1,pr,'PULSE','Clic droit');
  // états : voile, fureur, critique
  let sx=px+40;
  if(P.shield)sx+=pill(c,sx,ay,'Voile','#9fe8ff');
  if(ST.rage&&S.rageN>0)sx+=pill(c,sx,ay,'Fureur ×'+S.rageN+'  +'+S.rageN*5+' %','#ffb070',S.rageT/5);
  if(P.critOn&&P.firing&&!P.dead)sx+=pill(c,sx,ay,'Critique ×'+ST.critMul,'#fff6c8');
  // objets possédés, dans l'ordre d'acquisition
  const ids=Object.keys(owned),gap=Math.min(28,300/Math.max(1,ids.length)),x0=W-30-(ids.length-1)*gap;
  ids.forEach((id,i)=>{const u=UPI[id],x=x0+i*gap,y=H-40,rc=RAR[u.r].c;
    c.fillStyle='rgba(8,6,18,.85)';c.beginPath();c.arc(x,y,12,0,TAU);c.fill();c.strokeStyle=rc;c.lineWidth=1.6;c.stroke();
    glyph(c,u.t,x,y,6,rc);
    if(owned[id]>1){c.font='bold 10px Georgia,serif';c.fillStyle='#fff';c.textAlign='center';c.fillText(owned[id],x+9,y-9)}});
  if(ids.length){c.textAlign='right';c.font='italic 11px Georgia,serif';c.fillStyle='rgba(243,233,210,.55)';c.fillText(ids.length+' flamme'+(ids.length>1?'s':'')+' · liste dans la pause',W-18,H-14)}
  // bandeau
  if(S.banner){const b=S.banner,t=b.t/b.dur,a=t<.15?t/.15:t>.8?(1-t)/.2:1;c.globalAlpha=clamp(a,0,1);c.textAlign='center';
    const gd=c.createLinearGradient(0,0,W,0);gd.addColorStop(0,'rgba(0,0,0,0)');gd.addColorStop(.2,'rgba(0,0,0,.5)');gd.addColorStop(.8,'rgba(0,0,0,.5)');gd.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=gd;c.fillRect(0,H*.27,W,100);
    c.fillStyle='#fff3d8';c.shadowColor='#ff9a50';c.shadowBlur=22;c.font='400 38px Georgia,serif';ls(8);c.fillText(b.txt,W/2,H*.27+42);ls(0);c.shadowBlur=0;
    if(b.sub){c.font='italic 20px Georgia,serif';ls(3);c.fillStyle='#ffd58a';c.fillText(b.sub,W/2,H*.27+78);ls(0)}c.globalAlpha=1}
  // notifications : colonne discrète en haut à droite (3 max)
  const tl=S.toasts.slice(-3);let ty=100;
  tl.forEach(t=>{const a=clamp(Math.min(t.t*4,(3.6-t.t)*2),0,1),sl=(1-Math.min(1,t.t*5))*40;
    c.font='italic 13px Georgia,serif';const lines=t.sub?wrapTxt(c,t.sub,300).slice(0,3):[],h=30+lines.length*16,w=340,x=W-24-w+sl;
    c.globalAlpha=a;c.fillStyle='rgba(8,6,18,.8)';rrect(c,x,ty,w,h,6);c.fill();c.fillStyle=t.col;c.fillRect(x,ty+4,3,h-8);
    c.textAlign='left';c.font='400 15px Georgia,serif';ls(2);c.fillStyle=t.col;c.fillText(t.txt.toUpperCase(),x+14,ty+16);ls(0);
    c.font='italic 13px Georgia,serif';c.fillStyle='rgba(243,233,210,.92)';lines.forEach((l,k)=>c.fillText(l,x+14,ty+34+k*16));c.globalAlpha=1;ty+=h+6});
  // didacticiel
  if(S.stage===1&&S.mode==='play'&&S.runT<26){const a=clamp(Math.min(S.runT/1.5,(26-S.runT)/2),0,1);c.globalAlpha=a;c.textAlign='center';c.font='italic 18px Georgia,serif';ls(1);
    const tx=S.runT<13?'ZQSD · clic gauche : lumière · Espace : esquive · clic droit : pulsation — frappe SUR LE TEMPS pour monter en Tempo':'Les ombres sont invulnérables dans le noir. Éclaire-les. Fais briller les lanternes de pierre.',tw=c.measureText(tx).width+36;
    c.fillStyle='rgba(8,6,18,.65)';rrect(c,W/2-tw/2,H-110,tw,30,15);c.fill();c.fillStyle='#f3e9d2';c.fillText(tx,W/2,H-95);ls(0);c.globalAlpha=1}
  // tempo : réticule à anneau convergent (frappe quand l'anneau touche le centre) + jauge de combo
  if(S.mode==='play'&&!P.dead){
    const rx=S.cam3?W/2:(mouse.nx+1)/2*W,ry=S.cam3?H/2:(1-mouse.ny)/2*H,f=S.beatF,bk=S.beatK,tr=S.tier;
    c.save();c.translate(rx,ry);c.lineCap='round';
    c.globalAlpha=.25+.55*f;c.strokeStyle=tr?'#ffe9b0':'#ffd58a';c.lineWidth=1.5+f*1.2;c.beginPath();c.arc(0,0,15+(1-f)*34,0,TAU);c.stroke();
    c.globalAlpha=.5+.5*bk;c.lineWidth=1.8;c.strokeStyle=bk>.35?'#fff6d6':'rgba(255,213,138,.8)';c.beginPath();c.arc(0,0,13,0,TAU);c.stroke();
    if(S.cam3){c.globalAlpha=.85;c.fillStyle='#fff6d6';c.beginPath();c.arc(0,0,2,0,TAU);c.fill()}
    if(S.perfT>0){c.globalAlpha=S.perfT/.55;c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(0,0,13+(1-S.perfT/.55)*40,0,TAU);c.stroke()}
    c.restore();
    if(S.combo>0||S.tier>0){const x=40,y=96,seg=S.combo-tr*4;c.textAlign='left';c.font='italic 15px Georgia,serif';ls(1);
      c.fillStyle=tr?'#ffe3a0':'rgba(243,233,210,.8)';c.shadowColor='rgba(0,0,0,.8)';c.shadowBlur=4;c.fillText((TIERN[tr]||'Tempo')+'  ×'+S.combo,x,y);c.shadowBlur=0;ls(0);
      for(let i=0;i<4;i++){const on=tr>=4||i<seg;c.fillStyle=on?'#ffd58a':'rgba(255,213,138,.2)';if(on){c.shadowColor='#ffb050';c.shadowBlur=8}c.fillRect(x+i*18,y+12,14,4);c.shadowBlur=0}
      c.font='italic 11px Georgia,serif';c.fillStyle='rgba(243,233,210,.55)';c.fillText(tr?'+'+9*tr+' % dégâts':'agis sur le temps',x+80,y+15)}}
  // éclat de douleur et vignette de danger
  if(S.flash>0){const rg=c.createRadialGradient(W/2,H/2,H*.3,W/2,H/2,H*.85);rg.addColorStop(0,'rgba(255,30,60,0)');rg.addColorStop(1,'rgba(255,30,60,'+clamp(S.flash,0,.6)+')');c.fillStyle=rg;c.fillRect(0,0,W,H)}
  else if(low&&S.mode==='play'){const rg=c.createRadialGradient(W/2,H/2,H*.45,W/2,H/2,H*.9);rg.addColorStop(0,'rgba(255,30,60,0)');rg.addColorStop(1,'rgba(255,30,60,'+(.12+.08*Math.sin(S.t*6))+')');c.fillStyle=rg;c.fillRect(0,0,W,H)}}
function grain(){const c=g;c.save();c.setTransform(SC,0,0,SC,0,0);c.globalCompositeOperation='overlay';c.globalAlpha=.1;
  const ox=-Math.random()*192,oy=-Math.random()*192;for(let x=ox;x<W;x+=192)for(let y=oy;y<H;y+=192)c.drawImage(grainSpr,x,y);c.restore()}
function render(){const c=g;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,hudCv.width,hudCv.height);R3.render();hud()}

/* ---------- Icônes de cartes (SVG) ---------- */
function iconSVG(u,c){
  let h=0;for(const ch of u.id)h=(h*31+ch.charCodeAt(0))>>>0;
  const dots=1+h%4,rot=(h%7)*14;let s='<svg viewBox="0 0 100 100" width="100%" height="100%"><defs><radialGradient id="g'+u.id+'" cx="50%" cy="50%" r="55%"><stop offset="0" stop-color="'+c+'" stop-opacity=".45"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient></defs>';
  s+='<circle cx="50" cy="50" r="48" fill="url(#g'+u.id+')"/><g fill="none" stroke="'+c+'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">';
  s+='<circle cx="50" cy="50" r="44" stroke-opacity=".35" stroke-width="1.2"/>';
  if(u.t==='BEAM'){const n=u.id==='prisme'?3:1;for(let i=0;i<n;i++){const a=(i-(n-1)/2)*.5;const x1=50+Math.cos(a-.28)*36,y1=50+Math.sin(a-.28)*36,x2=50+Math.cos(a+.28)*36,y2=50+Math.sin(a+.28)*36;
      s+='<path d="M16 50 L'+x1+' '+y1+' L'+x2+' '+y2+' Z" fill="'+c+'" fill-opacity=".22"/>'}s+='<circle cx="18" cy="50" r="5" fill="'+c+'"/>'}
  else if(u.t==='PULSE'){s+='<circle cx="50" cy="50" r="7" fill="'+c+'"/><circle cx="50" cy="50" r="19"/><circle cx="50" cy="50" r="31" stroke-opacity=".6"/><circle cx="50" cy="50" r="41" stroke-opacity=".3"/>'}
  else if(u.t==='DASH'){s+='<path d="M20 62 Q45 55 78 34"/><path d="M26 74 Q50 66 84 48" stroke-opacity=".6"/><path d="M34 50 Q52 46 70 30" stroke-opacity=".4"/><circle cx="80" cy="33" r="6" fill="'+c+'"/>'}
  else if(u.t==='FIRE'){s+='<path d="M50 14 C56 30 74 40 70 62 C67 78 33 78 30 62 C27 48 40 44 42 30 C46 34 48 24 50 14Z" fill="'+c+'" fill-opacity=".25"/><path d="M50 44 C54 54 62 58 58 68 C55 76 45 76 42 68 C40 60 48 56 50 44Z" fill="'+c+'" fill-opacity=".6"/>'}
  else{s+='<path d="M50 16 L72 36 L28 36 Z" fill="'+c+'" fill-opacity=".2"/><rect x="33" y="36" width="34" height="34" rx="3"/><rect x="43" y="46" width="14" height="14" fill="'+c+'" fill-opacity=".7"/><path d="M38 70 L38 80 M62 70 L62 80"/>'}
  s+='</g><g fill="'+c+'" transform="rotate('+rot+' 50 50)">';for(let i=0;i<dots;i++){const a=i*TAU/dots;s+='<circle cx="'+(50+Math.cos(a)*46)+'" cy="'+(50+Math.sin(a)*46)+'" r="2.4"/>'}s+='</g></svg>';return s}

/* ---------- Marché (entre les étages, façon Brotato) ---------- */
const MK={offers:[],keep:[],rr:0};
const HEAL={id:'soin',n:'Mèche neuve',r:0,t:'LIFE',d:'Rend 2 PV.',heal:true};
const priceOf=u=>u.heal?Math.round(10+4*S.stage):Math.round([16,34,66][u.r]*(1+.12*(S.stage-1))*(1+.06*CFG.danger)+6*(owned[u.id]||0));
const rerollCost=()=>3+2*MK.rr+Math.floor(S.stage/2);
function genOffers(){
  const out=MK.keep.filter(o=>!o.sold);MK.keep=[];
  const avail=UP.filter(u=>(owned[u.id]||0)<u.max&&!out.some(o=>o.u===u));
  const w=[RAR[0].w,RAR[1].w+S.stage*2.2,RAR[2].w+S.stage*1.2];
  while(out.length<4&&avail.length){
    if(!out.some(o=>o.u.heal)&&P.hp<ST.maxHp&&Math.random()<.18){out.push({u:HEAL,locked:false,sold:false});continue}
    const wt=avail.map(u=>w[u.r]);let x=Math.random()*wt.reduce((a,b)=>a+b,0),i=0;
    for(;i<avail.length-1;i++){x-=wt[i];if(x<=0)break}
    out.push({u:avail.splice(i,1)[0],locked:false,sold:false})}
  out.sort((a,b)=>priceOf(a.u)-priceOf(b.u));MK.offers=out}
function openMarket(){
  S.mode='market';mouse.down=false;MK.rr=0;genOffers();renderMarket();show('market')}
const f1=n=>(Math.round(n*10)/10).toString().replace('.',',');
const STATD=[
 {k:'Vie max',v:s=>s.maxHp,fmt:x=>String(x),abs:1,up:1},
 {k:'Faisceau',v:s=>s.beamDps*s.beamMul*s.beams.length,fmt:x=>f1(x)+'/s',up:1},
 {k:'Portée',v:s=>s.beamRange,fmt:x=>String(Math.round(x)),up:1},
 {k:'Halo',v:s=>s.haloR,fmt:x=>String(Math.round(x)),up:1},
 {k:'Vitesse',v:s=>s.speed,fmt:x=>String(Math.round(x)),up:1},
 {k:'Esquive',v:s=>s.dashCd,fmt:x=>f1(x)+' s',up:-1},
 {k:'Charges',v:s=>s.dashMax,fmt:x=>String(x),abs:1,up:1,hide:1},
 {k:'Pulsation',v:s=>s.pulseCd,fmt:x=>f1(x)+' s',up:-1},
 {k:'Critique',v:s=>s.crit*100,fmt:x=>Math.round(x)+' %',abs:1,up:1},
 {k:'Braises',v:s=>s.emberMul,fmt:x=>'×'+f1(x),up:1},
 {k:'Feux follets',v:s=>s.wisps,fmt:x=>String(x),abs:1,up:1,hide:1}];
// écarts entre la flamme actuelle et celle obtenue avec un achat
function statDiffs(u){
  if(u.heal)return[];const a=ST,b=calcST(u.id),out=[];
  for(const d of STATD){const x=d.v(a),y=d.v(b);if(Math.abs(y-x)<1e-6)continue;
    const good=(y-x)*d.up>0,delta=d.abs?(y>x?'+':'−')+d.fmt(Math.abs(y-x)):(y>x?'+':'−')+Math.round(Math.abs(y/x-1)*100)+' %';
    out.push({k:d.k,from:d.fmt(x),to:d.fmt(y),delta,good})}
  return out}
function renderStats(hov){
  const o=hov>=0?MK.offers[hov]:null,df=o&&!o.sold?statDiffs(o.u):[],map={};df.forEach(d=>map[d.k]=d);
  let h='<tr><td>Vie</td><td>'+P.hp+' / '+ST.maxHp+(o&&o.u.heal&&!o.sold?' <span class="up">→ '+Math.min(ST.maxHp,P.hp+2)+'</span>':'')+'</td></tr>';
  for(const d of STATD){const x=d.v(ST),c=map[d.k];if(d.k==='Vie max')continue;if(d.hide&&!x&&!c)continue;
    h+='<tr><td'+(c?' class="ch"':'')+'>'+d.k+'</td><td'+(c?' class="ch"':'')+'>'+d.fmt(x)+(c?' <span class="'+(c.good?'up':'dn')+'">→ '+c.to+'</span>':'')+'</td></tr>'}
  if(map['Vie max'])h+='<tr><td class="ch">Vie max</td><td class="ch">'+ST.maxHp+' <span class="up">→ '+map['Vie max'].to+'</span></td></tr>';
  $('mkStats').innerHTML=h}
function buyOffer(i){
  const o=MK.offers[i];if(!o||o.sold)return;const u=o.u,pr=priceOf(u);
  if(S.embers<pr||(u.heal&&P.hp>=ST.maxHp))return;
  S.embers-=pr;o.sold=true;AU.card();
  if(u.heal){P.hp=Math.min(ST.maxHp,P.hp+2)}else{owned[u.id]=(owned[u.id]||0)+1;const old=ST.maxHp;recompute();if(ST.maxHp>old)P.hp=Math.min(ST.maxHp,P.hp+(ST.maxHp-old));P.dashCh=Math.min(P.dashCh,ST.dashMax)}
  renderMarket()}
function renderMarket(){
  $('mkLead').innerHTML='<span class="gold">'+S.embers+'</span> braises  ·  étage '+S.stage+' / '+LAST+' terminé  ·  <span class="sm">1-4 acheter · R relancer · Entrée continuer</span>';
  const row=$('mkRow');row.innerHTML='';
  MK.offers.forEach((o,i)=>{
    const u=o.u,r=RAR[u.r],pr=priceOf(u),el=document.createElement('div'),col=u.heal?'#9be6a8':r.c,full=u.heal&&P.hp>=ST.maxHp,poor=S.embers<pr;
    el.className='card sm'+(u.r===2?' leg':'')+(o.sold?' sold':'');el.style.setProperty('--rc',col);el.style.setProperty('--i',i);
    const have=owned[u.id]||0,df=statDiffs(u).slice(0,3);
    el.innerHTML='<div class="nb">'+(i+1)+'</div>'+(have?'<div class="st">'+have+' / '+u.max+'</div>':'')+'<div class="rar">'+(u.heal?'Soin':r.n)+'</div><div class="ico">'+iconSVG(u,col)+'</div><div class="nm">'+u.n+'</div><div class="ds">'+u.d+'</div>'+
      '<div class="df">'+df.map(d=>'<div class="'+(d.good?'up':'dn')+'">'+d.k+' '+d.delta+'</div>').join('')+'</div><div class="tg">'+(u.heal?'Vie':T[u.t])+'</div>';
    const b=document.createElement('button');b.className='buy'+(poor&&!o.sold?' poor':'');
    b.innerHTML=o.sold?'Acquis':full?'Vie pleine':poor?'Manque '+(pr-S.embers):'● '+pr+' braises';b.disabled=o.sold||poor||full;b.title=pr+' braises — touche '+(i+1);
    b.onclick=()=>buyOffer(i);
    const lk=document.createElement('button');lk.className='lock'+(o.locked?' on':'');lk.textContent=o.locked?'Gardé pour plus tard':'Garder';lk.disabled=o.sold;
    lk.onclick=()=>{o.locked=!o.locked;renderMarket()};
    el.onmouseenter=()=>renderStats(i);el.onmouseleave=()=>renderStats(-1);b.onfocus=()=>renderStats(i);b.onblur=()=>renderStats(-1);
    el.appendChild(b);el.appendChild(lk);row.appendChild(el)});
  const rc=rerollCost();$('bReroll').innerHTML='Relancer · '+rc+'<kbd>R</kbd>';$('bReroll').disabled=S.embers<rc;
  renderStats(-1);
  $('mkOwn').innerHTML=Object.keys(owned).map(id=>{const u=UPI[id];return'<span class="chip '+(u.r===2?'leg':u.r===1?'rare':'')+'" title="'+u.d+'">'+u.n+(owned[id]>1?' ×'+owned[id]:'')+'</span>'}).join('')||'<span class="sm">aucune flamme</span>'}
$('bReroll').onclick=()=>{const rc=rerollCost();if(S.embers<rc)return;S.embers-=rc;MK.rr++;MK.keep=MK.offers.filter(o=>o.locked&&!o.sold);AU.card();genOffers();renderMarket()};
$('bNext').onclick=()=>{MK.keep=MK.offers.filter(o=>o.locked&&!o.sold);AU.card();P.hp=Math.min(ST.maxHp,P.hp);startStage(S.stage+1)};

/* ---------- Préparation de la veillée : lieu, gardien, danger ---------- */
const dangerUnlocked=i=>i<=Math.min(DANGER.length-1,SV.dmax||0);
function openSetup(){
  S.mode='setup';CFG.map=mapUnlocked(CFG.map)?CFG.map:0;CFG.build=buildUnlocked(CFG.build)?CFG.build:0;CFG.danger=dangerUnlocked(CFG.danger)?CFG.danger:0;
  if(MAP!==MAPS[CFG.map])loadMap(MAPS[CFG.map]);renderSetup();show('setup')}
const hex6=n=>'#'+n.toString(16).padStart(6,'0');
function mapSVG(m){const t=m.theme,mo=hex6(t.moon),fg=hex6(t.fog),hs=hex6(t.hemiSky);
  return'<svg viewBox="0 0 40 40" width="100%" height="100%"><defs><linearGradient id="mp'+m.id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+hs+'"/><stop offset="1" stop-color="'+fg+'"/></linearGradient></defs>'+
    '<rect x="1" y="1" width="38" height="38" rx="5" fill="url(#mp'+m.id+')" stroke="'+mo+'" stroke-opacity=".6"/><circle cx="28" cy="12" r="5" fill="'+mo+'" fill-opacity=".9"/>'+
    (t.trees==='bamboo'?'<g stroke="'+mo+'" stroke-width="2" stroke-opacity=".8"><path d="M9 38V14M16 38V20M23 38V16"/></g>':t.trees==='maple'?'<path d="M4 38V28h10v10M26 38V24h10v14" fill="#000" fill-opacity=".45" stroke="'+mo+'" stroke-opacity=".5"/>':'<path d="M6 38V22M6 22q-4-6 2-9 4 1 4 6M30 38V24M30 24q-5-5 0-9 5 2 3 8" fill="none" stroke="'+hex6(t.petal)+'" stroke-width="2"/>')+'</svg>'}
function dangerSVG(n){let h='<svg viewBox="0 0 40 40" width="100%" height="100%">';const cols=['#c9d8ff','#ffd58a','#ff9a5a','#ff5a6a'];
  for(let i=0;i<=n;i++){const x=20+(i-n/2)*(n>2?9:11);h+='<path d="M'+x+' 8C'+(x+3)+' 16 '+(x+7)+' 20 '+(x+5)+' 27C'+(x+3)+' 33 '+(x-3)+' 33 '+(x-5)+' 27C'+(x-7)+' 21 '+(x-1)+' 18 '+x+' 8Z" fill="'+cols[n]+'" fill-opacity="'+(.35+.15*i)+'" stroke="'+cols[n]+'" stroke-width="1.4"/>'}
  return h+'</svg>'}
const unlProg={
 map:i=>i===1?[Math.min(5,SV.mbest.sanctuaire||0),5]:i===2?[Math.min(1,SV.wins),1]:null,
 build:i=>i===2?[Math.min(4,SV.best),4]:i===3?[Math.min(6,SV.best),6]:i===4?[SV.sanct?1:0,1]:null,
 danger:i=>[Math.min(SV.dmax||0,i-1),i-1]};
function renderSetup(){
  const mk=(host,kind,items,sel,ok,lock,pick,cls,ico,meta)=>{const h=$(host);h.innerHTML='';
    items.forEach((it,i)=>{const el=document.createElement('div'),u=ok(i),pg=u?null:unlProg[kind](i);
      el.className='opt '+(cls||'')+(i===sel?' sel':'')+(u?'':' locked');el.setAttribute('role','radio');el.setAttribute('aria-checked',i===sel?'true':'false');
      el.innerHTML='<div class="oi">'+ico(it,i,u)+'</div><div class="ot"><div class="on">'+(u?'':'🔒 ')+it.n+'</div><div class="od">'+(u?it.d:lock(i,it))+'</div>'+
        (u?'<div class="om">'+meta(it,i)+'</div>':(pg&&pg[1]>1?'<div class="pg"><i style="width:'+Math.round(pg[0]/pg[1]*100)+'%"></i></div><div class="om">'+pg[0]+' / '+pg[1]+'</div>':''))+'</div>';
      if(u){el.tabIndex=0;el.onclick=()=>{pick(i);AU.card()};el.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();pick(i);AU.card()}}}
      else el.setAttribute('aria-disabled','true');h.appendChild(el)})};
  mk('setMap','map',MAPS,CFG.map,mapUnlocked,(i,m)=>m.unl,i=>{CFG.map=i;loadMap(MAPS[i]);renderSetup();$('setMap').children[i].focus()},'',m=>mapSVG(m),(m,i)=>'Meilleur étage '+Math.min(LAST,SV.mbest[m.id]||0)+' / '+LAST);
  mk('setBuild','build',BUILDS,CFG.build,buildUnlocked,(i,b)=>b.unl,i=>{CFG.build=i;renderSetup();$('setBuild').children[i].focus()},'sm',(b,i,u)=>iconSVG({id:b.id==='prismiere'?'prisme':'b_'+b.id,t:['BEAM','BEAM','FIRE','DASH','GUARD'][i]},u?'#ffd58a':'#8a8aa0'),
    b=>{const s=BASE();b.ap(s);return'PV '+s.maxHp+' · '+Math.round(s.beamDps*s.beamMul*s.beams.length)+'/s'+(s.dashMax>1?' · 2 esquives':'')});
  mk('setDanger','danger',DANGER,CFG.danger,dangerUnlocked,(i)=>'Vaincre le boss au niveau « '+DANGER[i-1].n+' »',i=>{CFG.danger=i;renderSetup();$('setDanger').children[i].focus()},'sm',(d,i)=>dangerSVG(i),(d,i)=>'Braises de fin ×'+f1(1+.25*i)+(d.dmg>1?' · coups ×2':''));
  $('setSum').innerHTML='<b>'+MAP.n+'</b> · <b>'+BUILDS[CFG.build].n+'</b> · <b>'+DANGER[CFG.danger].n+'</b> — braises de fin ×'+f1(1+.25*CFG.danger);
  SV.sel={map:CFG.map,build:CFG.build,danger:CFG.danger};save()}
$('bGo').onclick=()=>{AU.init();AU.card();startRun()};
$('bSetupBack').onclick=toTitle;

/* ---------- Écrans ---------- */
const SCR=['title','help','shop','codex','cards','pause','end','setup','market'];
function show(id){for(const s of SCR)$(s).classList.toggle('hide',s!==id)}
const META=[
 {id:'hp',n:'Mèche robuste',d:'+1 point de vie maximum',max:3,cost:l=>40+l*50},
 {id:'dmg',n:'Verre pur',d:'+8 % de dégâts de lumière',max:5,cost:l=>30+l*25},
 {id:'spd',n:'Pas feutrés',d:'+5 % de vitesse',max:3,cost:l=>35+l*35},
 {id:'ember',n:'Poche à braises',d:'+20 % de braises récoltées',max:3,cost:l=>50+l*50},
 {id:'lan',n:'Étincelle d\'éveil',d:'Commence avec une lanterne allumée de plus',max:2,cost:l=>60+l*90},
 {id:'bless',n:'Bénédiction',d:'Commence avec une amélioration rare au hasard',max:1,cost:()=>220}];
function renderShop(){
  $('shopLead').innerHTML='Braises : <span class="gold">'+SV.embers+'</span> · bonus permanents pour toutes les parties';const t=$('shopTab');t.innerHTML='';
  for(const m of META){const l=SV.lv[m.id]||0,full=l>=m.max,c=m.cost(l),el=document.createElement('div');el.className='gc'+(full?' found':'');
    el.innerHTML='<div class="gn">'+m.n+'</div><div class="gd">'+m.d+'</div>';
    const bar=document.createElement('div');bar.className='gb';bar.innerHTML='<span class="pips">'+'●'.repeat(l)+'○'.repeat(m.max-l)+'</span>';
    const b=document.createElement('button');b.textContent=full?'Acquis':'● '+c+' braises';b.disabled=full||SV.embers<c;
    b.onclick=()=>{SV.embers-=c;SV.lv[m.id]=l+1;save();AU.card();renderShop();footer()};bar.appendChild(b);el.appendChild(bar);t.appendChild(el)}}
function renderCodex(){
  const n=SYN.filter(y=>SV.syn[y.id]).length;$('codexLead').textContent=n+' / '+SYN.length+' découvertes — certaines flammes se répondent';const t=$('codexTab');t.innerHTML='';
  for(const y of SYN){const k=SV.syn[y.id],el=document.createElement('div');el.className='gc '+(k?'found':'hid');
    const eq=y.need.map(i=>'<span class="chip '+(UPI[i].r===2?'leg':UPI[i].r===1?'rare':'')+'">'+(k?UPI[i].n:'?')+'</span>').join('<span>+</span>');
    el.innerHTML=k?'<div class="gn syn">✦ '+y.n+'</div><div class="gd">'+y.d+'</div><div class="eq">'+eq+'</div>'
      :'<div class="gn">? ? ?</div><div class="gd sm">Une flamme les lie… tout commence avec « '+UPI[y.need[0]].n+' ».</div><div class="eq">'+eq+'</div>';t.appendChild(el)}}
const VERSION='v1.1';
function footer(){const bw=Math.min(SV.best,LAST);
  $('foot').innerHTML='Meilleur étage <b>'+bw+' / '+LAST+'</b>  ·  <b>'+SV.embers+'</b> braises  ·  '+SV.runs+' partie'+(SV.runs>1?'s':'')+(SV.wins?'  ·  <b>'+SV.wins+'</b> aube'+(SV.wins>1?'s':''):'')+'  ·  '+SYN.filter(y=>SV.syn[y.id]).length+' / '+SYN.length+' synergies';
  $('ver').textContent=VERSION+' · roguelite de lumière · M : son'}
function toTitle(){S.mode='title';S.wp.length=0;E=[];SH=[];PK=[];ZN=[];RG=[];FL=[];S.banner=null;S.toasts=[];S.dim=1;recompute();show('title');footer()}
// braises flottantes de l'écran titre (CSS pur)
(function(){const fx=$('titleFx');for(let i=0;i<30;i++){const e=document.createElement('i');
  e.style.cssText='--x:'+(Math.random()*100).toFixed(1)+'%;--s:'+(3+Math.random()*7).toFixed(1)+';--d:'+(7+Math.random()*9).toFixed(1)+'s;--dl:-'+(Math.random()*14).toFixed(1)+'s;--w:'+((Math.random()-.5)*120).toFixed(0);fx.appendChild(e)}})();
$('bPlay').onclick=()=>{AU.init();AU.card();openSetup()};
$('bAgain').onclick=()=>{AU.card();startRun()};$('bEndSetup').onclick=()=>{AU.card();openSetup()};
$('bShop').onclick=()=>{AU.init();renderShop();show('shop')};$('bEndShop').onclick=()=>{renderShop();show('shop')};
$('bCodex').onclick=()=>{renderCodex();show('codex')};$('bHelp').onclick=()=>show('help');
for(const id of['bHelpBack','bShopBack','bCodexBack','bEndTitle'])$(id).onclick=toTitle;
$('bResume').onclick=()=>setPause(false);$('bQuit').onclick=()=>{S.mode='play';toTitle()};

/* ---------- Boucle ---------- */
let last=performance.now();
let ema=.016,nFr=0;
function frame(now){const raw=(now-last)/1000,dt=Math.min(.05,raw);last=now;R3.updateMouse();update(dt);render();
  // qualité adaptative : si la machine peine, on réduit la résolution interne
  ema=lerp(ema,Math.min(raw,.1),.04);if(++nFr>120&&ema>.03&&QUAL>.55){QUAL-=.15;nFr=0;resize()}
  requestAnimationFrame(frame)}
addEventListener('resize',resize);
R3=createRenderer({S,P,LANT,OBS,SEGS,A,mouse,get MAP(){return MAP},get ST(){return ST},get E(){return E},get SH(){return SH},get PK(){return PK},get PT(){return PT},get ZN(){return ZN},get RG(){return RG},get FL(){return FL}},cv);
recompute();resize();footer();show('title');
window.__H={AU,gainCombo,openMarket,openSetup,update,render,openCards,spawnEnemy,ignite,R3,S,P,get E(){return E},LANT,ST,owned,startRun,startStage,tryPulse,tryDash,keys,mouse,pickCard,SV};
requestAnimationFrame(frame);
