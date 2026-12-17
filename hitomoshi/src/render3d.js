/* ===================================================================
   Moteur graphique 3D de Hitomoshi (Three.js) — direction « HD-2D » :
   diorama nocturne, vraies lumières à ombres portées, brume, bloom,
   tilt-shift et étalonnage final par carte.
   Le monde de jeu reste en pixels logiques (1280×720) ; 1 unité 3D = 40 px.
   Nombre de lumières CONSTANT (aucune recompilation de shader en jeu).
   =================================================================== */
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

const U=40,TAU=Math.PI*2;
const X=x=>(x-640)/U,Z=y=>(y-365)/U;
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const angDiff=(a,b)=>((a-b+Math.PI)%TAU+TAU)%TAU-Math.PI;
function mulberry(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const _c=new THREE.Color();
const hexCache={};
function hexRGB(h){if(hexCache[h])return hexCache[h];_c.set(h);return hexCache[h]=[_c.r,_c.g,_c.b]}
function strRGB(s){const a=s.split(',').map(Number);_c.setRGB(a[0]/255,a[1]/255,a[2]/255,THREE.SRGBColorSpace);return[_c.r,_c.g,_c.b]}
const hdr=(r,g,b)=>new THREE.Color(r,g,b);

// étalonnage par carte : teinte des ombres, des hautes lumières, saturation
const GRADE={
  sanctuaire:{sh:[.88,.95,1.14],hi:[1.08,1.0,.9],sat:1.14,vig:.5},
  bambou:{sh:[.84,1.05,1.0],hi:[1.0,1.08,.88],sat:1.18,vig:.5},
  erables:{sh:[1.04,.88,.98],hi:[1.14,.99,.84],sat:1.2,vig:.46}};
// identité des gardiens par carte
const BOSSCOL={sanctuaire:{body:0x1a0e30,rim:[.55,.25,1]},bambou:{body:0x0a2a20,rim:[.2,.95,.6]},erables:{body:0x34100c,rim:[1,.3,.18]}};

export function createRenderer(C,canvas){
  const {S,P,LANT,OBS,A,SEGS}=C;
  const R=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
  R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x04050d);
  scene.fog=new THREE.FogExp2(0x080b1f,.013);
  const cam=new THREE.PerspectiveCamera(30,16/9,.5,200);
  const camBase=new THREE.Vector3(0,26.4,18.6),camLook=new THREE.Vector3(0,0,.9);
  const T={value:0};                                    // temps partagé par les shaders
  const tmpM=new THREE.Matrix4(),tmpQ=new THREE.Quaternion(),tmpV=new THREE.Vector3(),tmpS=new THREE.Vector3(),tmpE=new THREE.Euler(),tmpW=new THREE.Vector3(),tmpC=new THREE.Color();
  const UP=new THREE.Vector3(0,1,0);

  /* ---------- Lumières fixes (nombre constant → pas de recompilation) ---------- */
  const hemi=new THREE.HemisphereLight(0x34427a,0x0a0a16,.38);scene.add(hemi);
  const moon=new THREE.DirectionalLight(0x8fa8ff,.5);moon.position.set(-11,22,-7);
  moon.castShadow=true;moon.shadow.mapSize.set(2048,2048);
  Object.assign(moon.shadow.camera,{left:-20,right:20,top:14,bottom:-14,near:1,far:60});moon.shadow.bias=-.0004;moon.shadow.normalBias=.03;
  scene.add(moon);
  const warmFill=new THREE.DirectionalLight(0xff9db8,.16);warmFill.position.set(12,10,14);scene.add(warmFill);

  const halo=new THREE.PointLight(0xffc98a,30,10,1.4);halo.castShadow=true;
  halo.shadow.mapSize.set(768,768);halo.shadow.bias=-.0015;halo.shadow.camera.near=.25;halo.shadow.normalBias=.02;scene.add(halo);
  const spots=[0,1,2].map(i=>{const s=new THREE.SpotLight(0xffe7b0,0,16,.4,.6,1.1);s.castShadow=true;
    s.shadow.mapSize.set(i?512:1024);s.shadow.camera.near=.4;s.shadow.bias=-.0006;s.shadow.normalBias=.02;scene.add(s,s.target);return s});
  const lanLights=LANT.map(l=>{const p=new THREE.PointLight(0xffb465,0,9,1.4);p.position.set(X(l.x),1.1,Z(l.y));scene.add(p);return p});
  const flashLights=[0,1,2,3].map(()=>{const p=new THREE.PointLight(0xffecc4,0,8,1.5);scene.add(p);return p});

  /* ---------- Textures utilitaires ---------- */
  const radialTex=(a0,a1,a2)=>{const c=document.createElement('canvas');c.width=c.height=128;const m=c.getContext('2d'),g=m.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,`rgba(255,255,255,${a0})`);g.addColorStop(.55,`rgba(255,255,255,${a1})`);g.addColorStop(1,`rgba(255,255,255,${a2})`);m.fillStyle=g;m.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)};
  const mistTex=radialTex(.5,.18,0),discTex=radialTex(.9,.35,0);

  // pétales / feuilles qui tombent
  const NPET=110,petGeo=new THREE.PlaneGeometry(.15,.09),petMat=new THREE.MeshBasicMaterial({color:0xffb3c9,side:THREE.DoubleSide,transparent:true,opacity:.75,fog:true});
  const petals=new THREE.InstancedMesh(petGeo,petMat,NPET),pet=[];let petSx=1,petSy=1;
  for(let i=0;i<NPET;i++)pet.push({x:(Math.random()-.5)*34,y:Math.random()*8,z:(Math.random()-.5)*20,ph:Math.random()*TAU,sp:.5+Math.random()*.8});
  petals.frustumCulled=false;scene.add(petals);
  // brume basse (sprites teintés par la carte)
  const NMIST=14,mists=[];for(let i=0;i<NMIST;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:mistTex,transparent:true,opacity:.1,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    const sz=9+(i%3)*3.5;s.scale.set(sz,sz*.5,1);s.position.set(-16+i*2.8,.45+(i%4)*.3,-8+((i*7)%17));scene.add(s);mists.push(s)}
  // nappes de brume volumétrique (bruit fbm qui s'écarte autour de l'héroïne)
  const fogU={uT:T,uCol:{value:new THREE.Color(.5,.6,.8)},uP:{value:new THREE.Vector2()},uA:{value:.028}};
  const fogMats=[0,1].map(i=>new THREE.ShaderMaterial({uniforms:{...fogU,uS:{value:i?1.7:1},uO:{value:i*9.1},uA:i?{value:.02}:fogU.uA},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uT,uA,uS,uO;uniform vec3 uCol;uniform vec2 uP;varying vec2 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+17.;a*=.5;}return v;}
      void main(){vec2 p=vW*.12*uS+uO;float m=fbm(p+vec2(uT*.03,uT*.017))*fbm(p*1.6-vec2(uT*.02,-uT*.01)+4.);m=smoothstep(.06,.34,m);
        float d=length(vW-uP);float clear=smoothstep(1.8,6.5,d);gl_FragColor=vec4(uCol*m*uA*clear*2.2,1.);}`}));
  const fogPlanes=fogMats.map((m,i)=>{const p=new THREE.Mesh(new THREE.PlaneGeometry(50,34),m);p.rotation.x=-Math.PI/2;p.position.set(0,.3+i*1.1,-1);p.frustumCulled=false;scene.add(p);return p});
  // rayons de lune obliques (god rays discrets)
  const shaftU={uT:T,uCol:{value:new THREE.Color(.5,.6,1)},uA:{value:.06}};
  const shaftMat=new THREE.ShaderMaterial({uniforms:shaftU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uT,uA;uniform vec3 uCol;varying vec2 vUv;void main(){float w=smoothstep(0.,.5,1.-abs(vUv.x*2.-1.));float l=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.5,vUv.y);
      float s=.7+.3*sin(uT*.6+vUv.y*5.+vUv.x*9.);gl_FragColor=vec4(uCol*w*w*l*s*uA,1.);}`});
  const shafts=[];for(let i=0;i<7;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1.2+(i%3)*.8,15),shaftMat);m.position.set(-15+i*3.6,4.5,-9+(i*5%9));
    m.up.set(11,-22,7).normalize();m.lookAt(0,26,18);m.frustumCulled=false;scene.add(m);shafts.push(m)}
  // étoiles/braises hautes qui scintillent (visibles en bord d'écran)
  const stars=[];for(let i=0;i<70;i++)stars.push({x:(Math.random()-.5)*44,y:5+Math.random()*5,z:-13+Math.random()*13,ph:Math.random()*TAU,s:.12+Math.random()*.22});

  /* ---------- Décor reconstructible : une carte = un thème, des obstacles, des arbres ---------- */
  const mapGroup=new THREE.Group();scene.add(mapGroup);
  const fc=document.createElement('canvas');fc.width=2560;fc.height=1440;
  const gtex=new THREE.CanvasTexture(fc);gtex.colorSpace=THREE.SRGBColorSpace;gtex.anisotropy=8;
  const rc=document.createElement('canvas');rc.width=1280;rc.height=720;                       // rugosité : flaques humides = lisses
  const rtex=new THREE.CanvasTexture(rc);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(32,18),new THREE.MeshStandardMaterial({map:gtex,bumpMap:gtex,bumpScale:2.4,roughness:1,roughnessMap:rtex,metalness:.04}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const outerMat=new THREE.MeshStandardMaterial({color:0x0c1410,roughness:1});
  const outer=new THREE.Mesh(new THREE.PlaneGeometry(220,220),outerMat);
  outer.rotation.x=-Math.PI/2;outer.position.y=-.03;outer.receiveShadow=true;scene.add(outer);

  function paintFloor(th,mid){
    const f=fc.getContext('2d');f.setTransform(2,0,0,2,0,0);f.clearRect(0,0,1280,720);const r=mulberry(th.seed||11),F=th.floor;
    const W=1280,H=720,inA=(x,y,m=0)=>x>A.x-m&&x<A.x+A.w+m&&y>A.y-m&&y<A.y+A.h+m;
    const q=rc.getContext('2d');q.setTransform(1,0,0,1,0,0);q.fillStyle='#d2d2d2';q.fillRect(0,0,1280,720);
    f.fillStyle=`hsl(${F.veg[0]},26%,6%)`;f.fillRect(0,0,W,H);
    for(let i=0;i<1400;i++){const x=r()*W,y=r()*H;if(inA(x,y,14))continue;
      f.fillStyle=`hsla(${F.veg[0]+r()*F.veg[1]},${24+r()*24}%,${9+r()*14}%,.65)`;f.beginPath();f.arc(x,y,5+r()*24,0,TAU);f.fill()}
    f.save();f.beginPath();f.rect(A.x,A.y,A.w,A.h);f.clip();
    if(F.style==='earth'){
      f.fillStyle=`hsl(${F.h},${F.s}%,${F.l}%)`;f.fillRect(A.x,A.y,A.w,A.h);
      for(let i=0;i<900;i++){const x=A.x+r()*A.w,y=A.y+r()*A.h;f.fillStyle=`hsla(${F.h+(r()-.5)*30},${F.s+r()*14}%,${F.l-6+r()*16}%,.35)`;f.beginPath();f.ellipse(x,y,10+r()*40,6+r()*24,r()*3,0,TAU);f.fill()}
      for(let i=0;i<420;i++){const x=A.x+r()*A.w,y=A.y+r()*A.h;f.fillStyle=`hsla(${F.moss+r()*30},${34+r()*20}%,${14+r()*14}%,.5)`;f.beginPath();f.ellipse(x,y,5+r()*18,3+r()*9,r()*3,0,TAU);f.fill()}
      f.lineWidth=1.2;for(let i=0;i<1400;i++){const x=A.x+r()*A.w,y=A.y+r()*A.h,a=r()*TAU;f.strokeStyle=`hsla(${F.moss+r()*50},45%,${18+r()*22}%,.55)`;f.beginPath();f.moveTo(x,y);f.lineTo(x+Math.cos(a)*(5+r()*9),y+Math.sin(a)*(5+r()*9));f.stroke()}
      for(let i=0;i<46;i++){const x=A.x+40+r()*(A.w-80),y=A.y+40+r()*(A.h-80);f.fillStyle=`hsl(${F.h+10},8%,${24+r()*10}%)`;f.beginPath();f.ellipse(x,y,16+r()*12,11+r()*8,r()*3,0,TAU);f.fill();f.strokeStyle='rgba(0,0,0,.4)';f.lineWidth=1.5;f.stroke()}
    }else{
      const Tt=76;
      for(let y=A.y-20;y<A.y+A.h+Tt;y+=Tt)for(let x=A.x-((y/Tt|0)%2?Tt/2:0)-10;x<A.x+A.w+Tt;x+=Tt){
        const l=F.l+r()*13;f.fillStyle=`hsl(${F.h+r()*12},${F.s+r()*8}%,${l}%)`;f.fillRect(x+1.5,y+1.5,Tt-3,Tt-3);
        f.fillStyle='rgba(255,255,255,.07)';f.fillRect(x+1.5,y+1.5,Tt-3,2);f.fillRect(x+1.5,y+1.5,2,Tt-3);
        f.fillStyle='rgba(0,0,0,.35)';f.fillRect(x+1.5,y+Tt-3.5,Tt-3,2);f.fillRect(x+Tt-3.5,y+1.5,2,Tt-3);
        if(r()<.4){f.strokeStyle='rgba(0,0,0,.45)';f.lineWidth=1.3;f.beginPath();let cx=x+r()*Tt,cy=y+r()*Tt;f.moveTo(cx,cy);
          for(let k=0;k<4;k++){cx+=(r()-.5)*32;cy+=(r()-.5)*32;f.lineTo(cx,cy)}f.stroke()}
        if(r()<.34){f.fillStyle=`hsla(${F.moss-5+r()*35},38%,${16+r()*10}%,.55)`;f.beginPath();f.ellipse(x+r()*Tt,y+r()*Tt,6+r()*14,4+r()*9,r()*3,0,TAU);f.fill()}}
      if(mid==='sanctuaire'){f.fillStyle='rgba(215,195,150,.09)';f.fillRect(590,A.y,100,A.h);
        for(let i=0;i<1600;i++){const x=592+r()*96,y=A.y+r()*A.h;f.fillStyle=r()<.5?'rgba(235,220,180,.18)':'rgba(0,0,0,.22)';f.beginPath();f.arc(x,y,.8+r()*1.7,0,TAU);f.fill()}}
    }
    // flaques d'eau de pluie : sombres, bleutées, très lisses (reflets des lumières)
    const np=mid==='bambou'?15:mid==='erables'?11:9;
    for(let i=0;i<np;i++){const x=A.x+60+r()*(A.w-120),y=A.y+50+r()*(A.h-100),rx=22+r()*46,ry=rx*(.45+r()*.3),rot=r()*3;
      if(Math.abs(x-640)<150&&Math.abs(y-365)<150)continue;
      const g=f.createRadialGradient(x,y,2,x,y,rx);g.addColorStop(0,'rgba(8,16,34,.72)');g.addColorStop(.8,'rgba(12,22,44,.55)');g.addColorStop(1,'rgba(12,22,44,0)');
      f.fillStyle=g;f.beginPath();f.ellipse(x,y,rx,ry,rot,0,TAU);f.fill();
      f.strokeStyle='rgba(180,200,255,.10)';f.lineWidth=1.2;f.beginPath();f.ellipse(x,y,rx*.8,ry*.8,rot,.4,2.6);f.stroke();
      q.fillStyle='#262626';q.beginPath();q.ellipse(x,y,rx*.95,ry*.95,rot,0,TAU);q.fill()}
    f.translate(640,365);
    for(const[rad,c,w]of[[132,.36,3],[118,.2,1.2],[72,.28,2.4]]){f.strokeStyle=`rgba(${F.seal},${c})`;f.lineWidth=w;f.beginPath();f.arc(0,0,rad,0,TAU);f.stroke()}
    f.strokeStyle=`rgba(${F.seal},.26)`;f.lineWidth=1.8;
    for(let k=0;k<8;k++){const a=k*TAU/8;f.beginPath();f.moveTo(Math.cos(a)*72,Math.sin(a)*72);f.lineTo(Math.cos(a+TAU/16)*132,Math.sin(a+TAU/16)*132);f.lineTo(Math.cos(a+TAU/8)*72,Math.sin(a+TAU/8)*72);f.stroke()}
    f.beginPath();for(let k=0;k<5;k++){const a=-Math.PI/2+k*TAU*2/5;f.lineTo(Math.cos(a)*100,Math.sin(a)*100)}f.closePath();f.stroke();
    f.setTransform(2,0,0,2,0,0);
    // profondeur : ombre d'occlusion le long des bords de l'aire de jeu
    {const d=64,L=[[0,A.y,0,A.y+d,A.x,A.y,A.w,d],[0,A.y+A.h,0,A.y+A.h-d,A.x,A.y+A.h-d,A.w,d],[A.x,0,A.x+d,0,A.x,A.y,d,A.h],[A.x+A.w,0,A.x+A.w-d,0,A.x+A.w-d,A.y,d,A.h]];
      for(const l of L){const g=f.createLinearGradient(l[0],l[1],l[2],l[3]);g.addColorStop(0,'rgba(0,0,0,.5)');g.addColorStop(1,'rgba(0,0,0,0)');f.fillStyle=g;f.fillRect(l[4],l[5],l[6],l[7])}}
    f.restore();
    f.lineWidth=14;f.strokeStyle=`hsl(${F.h+10},14%,16%)`;f.strokeRect(A.x-7,A.y-7,A.w+14,A.h+14);
    f.lineWidth=2;f.strokeStyle='rgba(255,255,255,.12)';f.strokeRect(A.x-13,A.y-13,A.w+26,A.h+26);
    for(let i=0;i<260;i++){const x=r()*W,y=r()*H;f.fillStyle=`hsla(${F.fall[0]+r()*20},${F.fall[1]}%,${F.fall[2]+r()*20}%,${.25+r()*.4})`;f.beginPath();f.ellipse(x,y,3+r()*3,1.6+r()*1.6,r()*3,0,TAU);f.fill()}
    gtex.needsUpdate=true;rtex.needsUpdate=true}

  const stoneMat=new THREE.MeshStandardMaterial({color:0x3f4560,roughness:.9,metalness:0});
  const mossStoneMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,metalness:0});
  const redMat=new THREE.MeshStandardMaterial({color:0xa3342c,roughness:.5,metalness:.05});
  const woodMat=new THREE.MeshStandardMaterial({color:0x3a2418,roughness:.85});
  const bambooMat=new THREE.MeshStandardMaterial({color:0x4f8a4a,roughness:.55});
  const trunkMat=new THREE.MeshStandardMaterial({color:0x2a1a20,roughness:1});
  const blossomGeo=new THREE.IcosahedronGeometry(1,1);blossomGeo.userData.shared=true;
  const blossomMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.75,emissive:0x40142a,emissiveIntensity:.35});
  const toriiMat=new THREE.MeshStandardMaterial({color:0x160a0e,roughness:.6});
  const stalkGeo=new THREE.CylinderGeometry(.09,.12,1,6);stalkGeo.userData.shared=true;
  const bladeGeo=new THREE.ConeGeometry(.045,.55,3);bladeGeo.translate(0,.275,0);bladeGeo.userData.shared=true;
  const rockGeo=new THREE.IcosahedronGeometry(1,0);rockGeo.userData.shared=true;
  const boxG=new THREE.BoxGeometry(1,1,1);boxG.userData.shared=true;
  const sphG=new THREE.SphereGeometry(1,12,10);sphG.userData.shared=true;
  const cylG=new THREE.CylinderGeometry(1,1,1,8);cylG.userData.shared=true;
  const grassMat=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide});
  grassMat.onBeforeCompile=sh=>{sh.uniforms.uT=T;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>','vec3 transformed=vec3(position);transformed.x+=sin(uT*1.7+instanceMatrix[3][0]*.9+instanceMatrix[3][2]*.5)*.13*position.y;transformed.z+=cos(uT*1.3+instanceMatrix[3][2]*.8)*.08*position.y;')};
  const chMats=[];
  const waterU={uT:T,uCol:{value:new THREE.Color(.04,.09,.2)},uMoon:{value:new THREE.Color(.6,.7,1)}};
  const waterMat=new THREE.ShaderMaterial({uniforms:waterU,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uT;uniform vec3 uCol,uMoon;varying vec2 vW;
      void main(){vec2 p=vW*1.6;float w=sin(p.x*2.1+uT*1.1+sin(p.y*1.7+uT*.7))+sin(p.y*3.3-uT*1.4+p.x)+sin((p.x+p.y)*2.6+uT*.9);w=w/3.;
        float g=pow(clamp(w*.5+.5,0.,1.),9.);float st=smoothstep(.93,1.,sin(p.x*7.+uT*2.)*sin(p.y*9.-uT*1.6));
        vec3 c=uCol*(.7+.5*w)+uMoon*(g*.55+st*.5);gl_FragColor=vec4(c,.9);}`});
  const chochin=[];let flies=[];
  const treeR0=77;
  let bossStyle='sanctuaire';
  function clearMap(){
    mapGroup.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();if(o.isInstancedMesh)o.dispose()});
    while(mapGroup.children.length)mapGroup.remove(mapGroup.children[0]);lanMeshes.length=0;chochin.length=0}
  const lanMeshes=[];
  function inst(geo,mat,n,fill,shadow){ // InstancedMesh rempli par fill(i,v,q,s,color) ; retourne le mesh
    const im=new THREE.InstancedMesh(geo,mat,n);im.frustumCulled=false;
    for(let i=0;i<n;i++){tmpQ.identity();tmpV.set(0,0,0);tmpS.set(1,1,1);_c.set(0xffffff);fill(i,tmpV,tmpQ,tmpS,_c);tmpM.compose(tmpV,tmpQ,tmpS);im.setMatrixAt(i,tmpM);im.setColorAt(i,_c)}
    im.castShadow=!!shadow;mapGroup.add(im);return im}
  function buildMap(m){
    clearMap();const th=m.theme,treeR=mulberry(treeR0+m.id.length*13),mid=m.id;bossStyle=BOSSCOL[mid]?mid:'sanctuaire';
    // lumières ambiantes et ciel
    hemi.color.setHex(th.hemiSky);hemi.groundColor.setHex(th.hemiGnd);hemi.intensity=th.hemiI;
    moon.color.setHex(th.moon);moon.intensity=th.moonI;scene.fog.color.setHex(th.fog);scene.fog.density=th.fogD;scene.background.setHex(th.bg);outerMat.color.setHex(th.outer);
    stoneMat.color.setHex(th.stone);
    paintFloor(th,mid);
    const mc=th.mist.split(',').map(Number);fogU.uCol.value.setRGB(mc[0]/255,mc[1]/255,mc[2]/255);shaftU.uCol.value.setHex(th.moon);
    shaftU.uA.value=mid==='bambou'?.075:.055;
    waterU.uMoon.value.setHex(th.moon).multiplyScalar(1.1);waterU.uCol.value.setHex(th.fog).multiplyScalar(1.9).add(new THREE.Color(.01,.02,.05));
    // bordure en relief autour de l'aire de jeu (profondeur)
    {const x0=X(A.x)-.2,x1=X(A.x+A.w)+.2,z0=Z(A.y)-.2,z1=Z(A.y+A.h)+.2,hh=.3;
      for(const[cx,cz,w,d]of[[0,z0-.15,x1-x0+.9,.4],[0,z1+.15,x1-x0+.9,.4],[x0-.15,0,.4,z1-z0],[x1+.15,0,.4,z1-z0]]){
        const sl=new THREE.Mesh(boxG,stoneMat);sl.scale.set(w,hh,d);sl.position.set(cx,hh/2-.02,cz);sl.castShadow=sl.receiveShadow=true;mapGroup.add(sl)}}
    // obstacles
    for(const b of OBS){if(b.kind==='lantern')continue;
      const k=b.kind,h=k==='red'?.75:k==='wall'?1.9:k==='bamboo'?0:1.5,cx=X(b.x+b.w/2),cz=Z(b.y+b.h/2);
      if(k==='bamboo'){
        for(let i=0;i<4;i++){const hh=3.4+treeR()*2.2,a=i*TAU/4+treeR()*.6,d=i?.16+treeR()*.08:0;
          const st=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,hh,7),bambooMat);st.position.set(cx+Math.cos(a)*d,hh/2,cz+Math.sin(a)*d);st.rotation.z=(treeR()-.5)*.08;st.castShadow=st.receiveShadow=true;mapGroup.add(st);
          for(let j=1;j<4;j++){const nd=new THREE.Mesh(new THREE.TorusGeometry(.14,.025,5,8),bambooMat);nd.rotation.x=Math.PI/2;nd.position.set(st.position.x,hh*j/4,st.position.z);mapGroup.add(nd)}}
        continue}
      const mat=k==='red'?redMat:stoneMat;
      const mm=new THREE.Mesh(new THREE.BoxGeometry(b.w/U,h,b.h/U),mat);mm.position.set(cx,h/2,cz);mm.castShadow=mm.receiveShadow=true;mapGroup.add(mm);
      if(k!=='red'){const cap=new THREE.Mesh(new THREE.BoxGeometry(b.w/U+.14,.14,b.h/U+.14),stoneMat);cap.position.set(cx,h+.07,cz);cap.castShadow=true;mapGroup.add(cap)}
      else{ // piliers rouges : socle noir + bandeau doré
        const bs=new THREE.Mesh(new THREE.BoxGeometry(b.w/U+.1,.12,b.h/U+.1),toriiMat);bs.position.set(cx,.06,cz);mapGroup.add(bs);
        const bd=new THREE.Mesh(new THREE.BoxGeometry(b.w/U+.05,.07,b.h/U+.05),new THREE.MeshBasicMaterial({color:hdr(1.2,.85,.35)}));bd.position.set(cx,h-.1,cz);mapGroup.add(bd)}
      if(k!=='red'){ // mousse sur le dessus des pierres
        const mo=new THREE.Mesh(boxG,new THREE.MeshStandardMaterial({color:0x2c5a32,roughness:1}));mo.scale.set(b.w/U*.6,.05,b.h/U*.5);mo.position.set(cx-.1,h+.16,cz+.05);mapGroup.add(mo)}}
    // lanternes de pierre
    LANT.forEach((l,i)=>{
      const g=new THREE.Group();g.position.set(X(l.x),0,Z(l.y));
      const add=(geo,mat,y,sh=true)=>{const mm=new THREE.Mesh(geo,mat);mm.position.y=y;mm.castShadow=mm.receiveShadow=sh;g.add(mm);return mm};
      add(new THREE.BoxGeometry(.95,.22,.95),stoneMat,.11);
      add(new THREE.CylinderGeometry(.14,.18,.62,10),stoneMat,.53);
      const chMat=new THREE.MeshStandardMaterial({color:0x1a1c28,emissive:th.fire?0xa0ffb0:0xffb050,emissiveIntensity:0,roughness:.6});
      add(new THREE.BoxGeometry(.52,.46,.52),chMat,1.06,false);
      const roof=add(new THREE.ConeGeometry(.95,.6,4),stoneMat,1.58);roof.rotation.y=Math.PI/4;
      add(new THREE.SphereGeometry(.09,8,8),stoneMat,1.84);
      const moss=add(new THREE.BoxGeometry(1.0,.07,1.0),new THREE.MeshStandardMaterial({color:0x2c5a32,roughness:1}),.24,false);moss.scale.set(.8,1,.8);
      mapGroup.add(g);lanMeshes.push({g,chMat});
      lanLights[i].position.set(X(l.x),1.1,Z(l.y));lanLights[i].color.setHex(th.fire?0xb8ffc0:0xffb465)});
    // torii monumental au nord + gardiens renards de pierre
    if(th.torii){const torii=new THREE.Group();torii.position.set(0,0,Z(84)-.9);
      for(const sx of[-2.6,2.6]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.26,.32,4.4,14),redMat);p.position.set(sx,2.2,0);p.castShadow=p.receiveShadow=true;torii.add(p)}
      const kasa=new THREE.Mesh(new THREE.BoxGeometry(8.6,.34,.8),toriiMat);kasa.position.y=4.55;
      const kasa2=new THREE.Mesh(new THREE.BoxGeometry(7.2,.3,.62),redMat);kasa2.position.y=4.25;
      const nuki=new THREE.Mesh(new THREE.BoxGeometry(6.2,.3,.4),redMat);nuki.position.y=3.5;
      for(const mm of[kasa,kasa2,nuki]){mm.castShadow=true;torii.add(mm)}
      const rope=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,5.2,6),new THREE.MeshStandardMaterial({color:0xcdb98a,roughness:1}));rope.rotation.z=Math.PI/2;rope.position.set(0,3.2,.12);torii.add(rope); // shimenawa
      for(let i=-2;i<=2;i++){const sd=new THREE.Mesh(boxG,new THREE.MeshBasicMaterial({color:0xe8e4d8}));sd.scale.set(.16,.34,.02);sd.position.set(i*.95,2.95,.13);sd.rotation.z=(i%2?.12:-.12);torii.add(sd)}
      mapGroup.add(torii);
      for(const sx of[-1,1]){const kg=new THREE.Group();kg.position.set(sx*3.9,0,Z(84)-.2);kg.rotation.y=sx>0?-.5:.5;
        const am=(geo,mat,x,y,z,s1,s2,s3)=>{const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(s1,s2,s3);o.castShadow=true;kg.add(o);return o};
        am(boxG,stoneMat,0,.2,0,.9,.4,.9);am(sphG,stoneMat,0,.85,0,.42,.55,.36);am(sphG,stoneMat,0,1.5,.1,.28,.3,.26);
        for(const e of[-1,1]){const ea=new THREE.Mesh(new THREE.ConeGeometry(.1,.3,4),stoneMat);ea.position.set(e*.15,1.85,.05);kg.add(ea);
          const ey=new THREE.Mesh(sphG,new THREE.MeshBasicMaterial({color:hdr(2.4,.5,.3)}));ey.scale.setScalar(.045);ey.position.set(e*.1,1.55,.33);kg.add(ey)}
        const tl=new THREE.Mesh(new THREE.ConeGeometry(.22,.8,6),stoneMat);tl.position.set(0,.8,-.45);tl.rotation.x=-.9;kg.add(tl);
        mapGroup.add(kg)}}
    // feuillage
    const L=th.leaf;blossomMat.emissive.setHSL(L[0]/360,.6,.16);
    function tree(x,z,s,nb=54){
      const t=new THREE.Mesh(new THREE.CylinderGeometry(.16*s,.3*s,3.2*s,8),trunkMat);t.position.set(x,1.6*s,z);t.rotation.z=(treeR()-.5)*.2;t.castShadow=true;mapGroup.add(t);
      const im=new THREE.InstancedMesh(blossomGeo,blossomMat,nb),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3();
      for(let i=0;i<nb;i++){const a=treeR()*TAU,d=Math.sqrt(treeR())*2.2*s,y=3.6*s+(treeR()-.4)*1.6*s,k=(.55+treeR()*.65)*s;
        v.set(x+Math.cos(a)*d,y,z+Math.sin(a)*d);sc.set(k,k*.8,k);mx.compose(v,q,sc);im.setMatrixAt(i,mx);
        _c.setHSL((L[0]+treeR()*L[1])/360,Math.min(1,L[2]+treeR()*.3),L[3]+treeR()*.22);im.setColorAt(i,_c)}
      im.castShadow=true;mapGroup.add(im)}
    const TR=[[-16,-6.5,1.1],[-17.5,.4,1.2],[-16,6.8,1.1],[16,-6.5,1.1],[17.5,.4,1.2],[16,6.8,1.1],[-9.5,-9.8,1.15],[9.5,-9.8,1.15],[-4.8,-11.2,1.1],[4.8,-11.2,1.1],[-18,10,1],[18,10,1],[-13,-11,1],[13,-11,1]];
    if(th.trees==='bamboo'){
      const N=150,im=new THREE.InstancedMesh(stalkGeo,bambooMat,N),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),sc=new THREE.Vector3(),eu=new THREE.Euler();let n=0;
      while(n<N){const x=(treeR()-.5)*46,z=(treeR()-.5)*30;if(Math.abs(x)<16.8&&Math.abs(z)<9.6)continue;
        const hh=z>0?4.5+treeR()*3:9+treeR()*7;eu.set((treeR()-.5)*.06,0,(treeR()-.5)*.06);q.setFromEuler(eu);v.set(x,hh/2,z);sc.set(1+treeR()*.8,hh,1+treeR()*.8);mx.compose(v,q,sc);im.setMatrixAt(n,mx);
        _c.setHSL((95+treeR()*40)/360,.4+treeR()*.2,.22+treeR()*.14);im.setColorAt(n,_c);n++}
      mapGroup.add(im);
      [[-16,-7,1],[16,-7,1],[-17,8,1],[17,8,1],[0,-11.5,1.1]].forEach(a=>tree(a[0],a[1],a[2],30))}
    else if(th.trees==='maple'){
      TR.forEach(a=>tree(a[0],a[1],a[2]));
      // parois de la gorge
      for(let i=0;i<10;i++){const sx=i<5?-1:1,hh=4+treeR()*4,w=2.6+treeR()*2.4,d=3+treeR()*3;
        const cl=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),stoneMat);cl.position.set(sx*(20.5+treeR()*3),hh/2-.2,-9+(i%5)*4.4+treeR()*1.5);cl.rotation.y=treeR()*.5;cl.castShadow=cl.receiveShadow=true;mapGroup.add(cl)}}
    else TR.forEach(a=>tree(a[0],a[1],a[2]));
    // herbes qui ondulent : bords de l'aire et hors-jeu
    {const NG=900,gr=mulberry(31+mid.length);const gh=th.floor.moss;
      const im=inst(bladeGeo,grassMat,NG,(i,v,q,s,c)=>{let x,z,ok=false;
        for(let k=0;k<12&&!ok;k++){x=(gr()-.5)*40;z=(gr()-.5)*26;const inside=Math.abs(x)<14.3&&z>-7.1&&z<7.2;ok=!inside||(i%5===0&&(Math.abs(x)>13.2||z<-6.1||z>6.3))}
        v.set(x,.01,z);tmpE.set(0,gr()*TAU,0);q.setFromEuler(tmpE);const h=.5+gr()*1.1;s.set(1,h,1);c.setHSL((gh+gr()*30-10)/360,.38+gr()*.22,.1+gr()*.13)});im.receiveShadow=false}
    // pierres moussues (hors-jeu et coins)
    {const NR=70,rr=mulberry(53+mid.length);
      inst(rockGeo,mossStoneMat,NR,(i,v,q,s,c)=>{let x,z,ok=false;for(let k=0;k<12&&!ok;k++){x=(rr()-.5)*38;z=(rr()-.5)*24;ok=Math.abs(x)>14.8||z<-7.7||z>7.7}
        const sz=.12+rr()*.35;v.set(x,sz*.35,z);tmpE.set(rr()*3,rr()*3,rr()*3);q.setFromEuler(tmpE);s.set(sz*1.3,sz*.8,sz);
        c.setHSL((th.floor.moss+rr()*30)/360,.18+rr()*.3,.12+rr()*.14)},false)}
    // lanternes en papier sur poteaux (nord) — lueur ajoutée à chaque image
    {const xs=mid==='bambou'?[-12.5,-6,6,12.5]:[-12.5,-8.4,-4.4,4.4,8.4,12.5],col=th.fire?[.7,1.5,.9]:[1.6,.8,.3];
      for(const x of xs){const z=-7.85+(Math.abs(x)*7%3)*.12,hh=2.1+(Math.abs(x)*3%2)*.3;
        const pl=new THREE.Mesh(cylG,woodMat);pl.scale.set(.06,hh,.06);pl.position.set(x,hh/2,z);pl.castShadow=true;mapGroup.add(pl);
        const arm=new THREE.Mesh(boxG,woodMat);arm.scale.set(.5,.05,.05);arm.position.set(x+.25,hh-.02,z);mapGroup.add(arm);
        const lb=new THREE.Mesh(sphG,new THREE.MeshBasicMaterial({color:new THREE.Color(col[0],col[1],col[2]).multiplyScalar(1.5)}));lb.scale.set(.2,.27,.2);lb.position.set(x+.5,hh-.32,z);mapGroup.add(lb);
        const lc=new THREE.Mesh(cylG,toriiMat);lc.scale.set(.1,.03,.1);lc.position.set(x+.5,hh-.03,z);mapGroup.add(lc);
        chochin.push({x:x+.5,y:hh-.32,z,seed:x*1.7,col})}}
    // eau et ponts : mare au sanctuaire, torrent aux érables
    if(mid!=='bambou'){
      const wt=new THREE.Mesh(new THREE.PlaneGeometry(mid==='erables'?60:18,1.9),waterMat);wt.rotation.x=-Math.PI/2;wt.position.set(mid==='erables'?0:-9.5,.03,8.85);wt.renderOrder=1;mapGroup.add(wt);
      const bx=mid==='erables'?8.5:-9.5;
      for(let i=0;i<7;i++){const k=i/6,zc=7.7+k*2.3,y=.12+Math.sin(k*Math.PI)*.42,tilt=Math.cos(k*Math.PI)*.38;
        const pk=new THREE.Mesh(boxG,mid==='erables'?redMat:stoneMat);pk.scale.set(1.5,.1,.42);pk.position.set(bx,y,zc);pk.rotation.x=-tilt;pk.castShadow=pk.receiveShadow=true;mapGroup.add(pk)}
      for(const sx of[-.72,.72])for(const k of[0,.5,1]){const po=new THREE.Mesh(cylG,redMat);po.scale.set(.05,.55,.05);po.position.set(bx+sx,.3+Math.sin(k*Math.PI)*.42,7.7+k*2.3);po.castShadow=true;mapGroup.add(po)}
      for(const sx of[-.72,.72]){const rl=new THREE.Mesh(boxG,redMat);rl.scale.set(.05,.05,2.5);rl.position.set(bx+sx,.62,8.85);mapGroup.add(rl)}
    }else{ // bambouseraie : troncs abattus et planches
      for(let i=0;i<5;i++){const lg=new THREE.Mesh(cylG,bambooMat);lg.scale.set(.1,2.4+treeR()*1.6,.1);lg.rotation.set(Math.PI/2,0,treeR()*3);lg.position.set((treeR()-.5)*34,.1,8.2+treeR()*1.6);mapGroup.add(lg)}}
    // pétales / feuilles, brume
    petMat.color.setHex(th.petal);petSx=mid==='erables'?1.9:mid==='bambou'?1.8:1;petSy=mid==='erables'?1.9:mid==='bambou'?.45:1;
    mists.forEach(s=>{s.material.color.setRGB(mc[0]/255,mc[1]/255,mc[2]/255)});
    // lucioles
    flies=[];const nf=th.fire?90:mid==='erables'?24:30;for(let i=0;i<nf;i++)flies.push({x:(Math.random()-.5)*34,z:(Math.random()-.5)*20,y:.4+Math.random()*2.4,ph:Math.random()*TAU,sp:.3+Math.random()*.6,
      col:th.fire?[.7,1.5,.7]:mid==='erables'?[1.6,.8,.3]:[1.1,1.2,1.7]});
    const gd=GRADE[mid]||GRADE.sanctuaire;grade.uniforms.uSh.value.set(gd.sh[0],gd.sh[1],gd.sh[2]);grade.uniforms.uHi.value.set(gd.hi[0],gd.hi[1],gd.hi[2]);grade.uniforms.uSat.value=gd.sat;grade.uniforms.uVig.value=gd.vig;
    for(const g of dying)killDying(g);dying.length=0;
    for(const[,g]of EN){scene.remove(g);disposeEnemy(g)}EN.clear()}

  /* ---------- Particules lumineuses (un seul draw call, additif) ---------- */
  const GN=6000,gPos=new Float32Array(GN*3),gCol=new Float32Array(GN*3),gSiz=new Float32Array(GN),gAlp=new Float32Array(GN);let gn=0;
  const gGeo=new THREE.BufferGeometry();
  gGeo.setAttribute('position',new THREE.BufferAttribute(gPos,3).setUsage(THREE.DynamicDrawUsage));
  gGeo.setAttribute('color',new THREE.BufferAttribute(gCol,3).setUsage(THREE.DynamicDrawUsage));
  gGeo.setAttribute('size',new THREE.BufferAttribute(gSiz,1).setUsage(THREE.DynamicDrawUsage));
  gGeo.setAttribute('alpha',new THREE.BufferAttribute(gAlp,1).setUsage(THREE.DynamicDrawUsage));
  const gMat=new THREE.ShaderMaterial({uniforms:{uPx:{value:600}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float size;attribute float alpha;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uPx;
      void main(){vC=color;vA=alpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=max(1.,size*uPx/-mv.z);}`,
    fragmentShader:`varying vec3 vC;varying float vA;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;if(r>1.)discard;float a=pow(clamp(1.-r,0.,1.),2.2);gl_FragColor=vec4(vC*a*vA,1.);}`});
  const gPts=new THREE.Points(gGeo,gMat);gPts.frustumCulled=false;scene.add(gPts);
  function glow(x,y,z,size,rgb,a){if(gn>=GN)return;const i=gn++;gPos[i*3]=x;gPos[i*3+1]=y;gPos[i*3+2]=z;gCol[i*3]=rgb[0];gCol[i*3+1]=rgb[1];gCol[i*3+2]=rgb[2];gSiz[i]=size;gAlp[i]=a}
  // particules propres au moteur (dissolutions, étincelles d'impact, éclats) — pool fixe
  const FXN=700,fx=[];for(let i=0;i<FXN;i++)fx.push({l:0,m:1,x:0,y:0,z:0,vx:0,vy:0,vz:0,s:.1,c:[1,1,1],g:0,d:1});let fxi=0;
  function emit(x,y,z,vx,vy,vz,l,s,c,g=0,d=1){const p=fx[fxi=(fxi+1)%FXN];p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;p.l=p.m=l;p.s=s;p.c=c;p.g=g;p.d=d}
  function burst(x,y,z,n,sp,l,s,c,up=0,g=0){for(let i=0;i<n;i++){const a=Math.random()*TAU,v=(.3+Math.random()*.7)*sp;emit(x,y,z,Math.cos(a)*v,up+Math.random()*sp*.5,Math.sin(a)*v,l*(.6+Math.random()*.7),s*(.6+Math.random()*.8),c,g,1.2)}}
  function stepFx(dt){for(const p of fx){if(p.l<=0)continue;p.l-=dt;if(p.l<=0)continue;const k=Math.exp(-p.d*dt);p.vx*=k;p.vz*=k;p.vy=p.vy*k+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.y<.04){p.y=.04;p.vy*=-.3}
      const a=p.l/p.m;glow(p.x,p.y,p.z,p.s*(.5+.5*a),p.c,Math.min(1,a*1.4))}}

  /* ---------- Faisceau volumétrique, anneaux, zones, télégraphes ---------- */
  const beamGeo=(()=>{const g=new THREE.CylinderGeometry(0,1,1,28,1,true);g.translate(0,-.5,0);g.rotateZ(Math.PI/2);return g})();
  const beamMats=[0,1,2].map(()=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(1,.9,.6)},uA:{value:0},uT:T},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uCol;uniform float uA,uT;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
      void main(){float t=1.-vUv.y;float f=pow(clamp(abs(dot(normalize(vN+vec3(1e-5)),normalize(vV))),0.,1.),1.4);float s=clamp(1.-t,0.,1.);
        float rays=.55+.45*sin(vUv.x*62.8+sin(vUv.x*20.+uT*.8)*1.4+uT*.6)*sin(vUv.x*37.7-uT*.5);
        float flow=.82+.18*sin(t*34.-uT*11.+vUv.x*25.);
        float a=pow(s,1.25)*smoothstep(0.,.06,clamp(t,0.,1.))*f*uA*rays*flow;gl_FragColor=vec4(uCol*a*1.25,1.);}`}));
  const beams=beamMats.map(m=>{const b=new THREE.Mesh(beamGeo,m);b.frustumCulled=false;b.visible=false;scene.add(b);return b});
  const causticMats=[0,1,2].map(()=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(1,.9,.6)},uA:{value:0},uT:T},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 uCol;uniform float uA,uT;varying vec2 vUv;
      void main(){vec2 p=(vUv-.5)*9.;float v=0.;for(int i=0;i<3;i++){p+=vec2(sin(p.y*1.1+uT*1.3+float(i)*1.7),cos(p.x*1.0-uT*1.1+float(i)))*.62;v+=abs(sin(p.x*1.4)*sin(p.y*1.4));}
        v=pow(v/3.,1.5)*2.2;float d=length(vUv-.5)*2.;float m=smoothstep(1.,.15,d);gl_FragColor=vec4(uCol*m*m*(.25+v)*uA,1.);}`}));
  const caustics=causticMats.map(m=>{const c=new THREE.Mesh(new THREE.PlaneGeometry(1,1),m);c.rotation.x=-Math.PI/2;c.position.y=.05;c.visible=false;c.frustumCulled=false;scene.add(c);return c});
  // anneaux / ondes : un seul shader (bande douce + noyau fin + pointillés optionnels)
  const ringPlane=new THREE.PlaneGeometry(2,2);
  const ringMat=()=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(1,1,1)},uA:{value:1},uT:T,uDash:{value:0},uW:{value:.2},uFill:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 uCol;uniform float uA,uT,uDash,uW,uFill;varying vec2 vUv;
      void main(){vec2 p=vUv-.5;float d=length(p)*2.;if(d>1.)discard;float band=smoothstep(1.-uW,1.,d);float core=smoothstep(.93,.985,d)*smoothstep(1.,.985,d)*2.;
        float dash=mix(1.,smoothstep(-.2,.45,sin(atan(p.y,p.x)*12.+uT*1.6)),uDash);
        float fill=uFill*(1.-d)*(1.-d);gl_FragColor=vec4(uCol*uA*((band*.8+core)*dash+fill),1.);}`});
  const rings=[];for(let i=0;i<22;i++){const m=new THREE.Mesh(ringPlane,ringMat());m.rotation.x=-Math.PI/2;m.visible=false;m.frustumCulled=false;scene.add(m);rings.push(m)}
  const zoneRings=[];for(let i=0;i<30;i++){const m=new THREE.Mesh(ringPlane,ringMat());m.rotation.x=-Math.PI/2;m.position.y=.06;m.visible=false;m.frustumCulled=false;scene.add(m);zoneRings.push(m)}
  const sigils=[];for(let i=0;i<10;i++){const m=new THREE.Mesh(ringPlane,ringMat());m.rotation.x=-Math.PI/2;m.position.y=.07;m.visible=false;m.frustumCulled=false;m.material.uniforms.uDash.value=1;m.material.uniforms.uW.value=.09;m.material.uniforms.uFill.value=.35;scene.add(m);sigils.push(m)}
  const haloRing=new THREE.Mesh(ringPlane,ringMat());haloRing.rotation.x=-Math.PI/2;haloRing.position.y=.065;haloRing.frustumCulled=false;
  Object.assign(haloRing.material.uniforms,{uDash:{value:1},uW:{value:.035},uFill:{value:.06}});scene.add(haloRing);
  // éclairs de chaîne : segments irréguliers
  const NB=6,NSEG=8,boltGeo=new THREE.BoxGeometry(1,.05,.07);
  const bolts=[];for(let i=0;i<NB;i++){const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}),ms=[];
    for(let k=0;k<NSEG;k++){const m=new THREE.Mesh(boltGeo,mat);m.visible=false;m.frustumCulled=false;scene.add(m);ms.push(m)}bolts.push({mat,ms})}
  const discs=[];for(let i=0;i<30;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:discTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    m.rotation.x=-Math.PI/2;m.position.y=.04;m.visible=false;scene.add(m);discs.push(m)}
  const telMat=()=>new THREE.ShaderMaterial({uniforms:{uA:{value:0},uT:T,uLen:{value:10}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uA,uT,uLen;varying vec2 vUv;void main(){float edge=smoothstep(.78,.97,abs(vUv.y*2.-1.));float st=.5+.5*sin(vUv.x*uLen*1.7-uT*10.);
      float fade=(1.-vUv.x*.7)*smoothstep(0.,.03,vUv.x);vec3 col=mix(vec3(1.,.18,.26)*(.35+.55*st),vec3(1.9,.7,.5),edge);gl_FragColor=vec4(col*fade*uA*(.5+edge),1.);}`});
  const tels=[0,1,2,3].map(()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),telMat());m.rotation.x=-Math.PI/2;m.position.y=.06;m.visible=false;m.frustumCulled=false;scene.add(m);return m});
  tels.forEach(m=>{m.geometry=m.geometry.clone();m.geometry.translate(.5,0,0)});

  /* ---------- Héroïne : esprit renard ---------- */
  const hero=new THREE.Group();
  const heroMat=new THREE.MeshBasicMaterial({color:new THREE.Color(1.0,.93,.8)});
  const outline=new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,.8,.3),side:THREE.BackSide});
  const earIn=new THREE.MeshBasicMaterial({color:0xff9d8a}),eyeM=new THREE.MeshBasicMaterial({color:0x2a1a2c}),glint=new THREE.MeshBasicMaterial({color:0xffffff}),mark=new THREE.MeshBasicMaterial({color:new THREE.Color(1.8,.3,.2)});
  const body=new THREE.Mesh(new THREE.SphereGeometry(.34,20,16),heroMat);body.scale.set(1,1.05,1);hero.add(body);const ob=new THREE.Mesh(body.geometry,outline);ob.scale.set(1.13,1.17,1.13);hero.add(ob);
  const ears=[],eyesH=[];
  for(const s of[-1,1]){
    const eg=new THREE.Group();eg.position.set(-.07,.3,s*.2);
    const ear=new THREE.Mesh(new THREE.ConeGeometry(.13,.34,4),heroMat);ear.position.y=.17;eg.add(ear);
    const oe=new THREE.Mesh(ear.geometry,outline);oe.position.y=.17;oe.scale.setScalar(1.3);eg.add(oe);
    const inner=new THREE.Mesh(new THREE.ConeGeometry(.07,.2,4),earIn);inner.position.set(.03,.14,0);eg.add(inner);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.05,.1,4),eyeM);tip.position.set(0,.32,0);eg.add(tip);
    hero.add(eg);ears.push({eg,s});
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.05,8,8),eyeM);eye.position.set(.3,.06,s*.13);hero.add(eye);
    const gl=new THREE.Mesh(new THREE.SphereGeometry(.016,6,6),glint);gl.position.set(.025,.025,.02);eye.add(gl);eyesH.push(eye);
    // marques de renard sur les joues
    for(let k=0;k<2;k++){const mk=new THREE.Mesh(new THREE.ConeGeometry(.025,.13,4),mark);mk.position.set(.25,-.04-k*.05,s*(.24+k*.03));mk.rotation.set(s*(1.2+k*.25),0,1.5);hero.add(mk)}}
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xff8a7a}));nose.position.set(.35,-.02,0);hero.add(nose);
  const ruff=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(1.5,1.4,1.2)}));ruff.scale.set(1.1,.7,1.4);ruff.position.set(.12,-.24,0);hero.add(ruff);
  // lanterne suspendue à une perche, avec balancement
  const lanG=new THREE.Group();
  const paper=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),new THREE.MeshBasicMaterial({color:new THREE.Color(2.0,1.5,.8)}));paper.scale.set(1,1.25,1);lanG.add(paper);
  for(const yy of[.17,-.17]){const cp=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.035,8),toriiMat);cp.position.y=yy;lanG.add(cp)}
  const ribs=new THREE.Mesh(new THREE.TorusGeometry(.13,.008,4,14),new THREE.MeshBasicMaterial({color:0x6a2a10}));ribs.rotation.x=Math.PI/2;ribs.scale.set(1,1,1);lanG.add(ribs);
  scene.add(lanG);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,1,5),new THREE.MeshBasicMaterial({color:0x6a4a30}));scene.add(pole);
  const lp=new THREE.Vector3(),lv=new THREE.Vector3(),lt=new THREE.Vector3();let lanInit=false;
  // queues : sphères instanciées dégradées (une principale qui suit la traînée + deux queues latérales)
  const NT=26,tails=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85}),NT);tails.frustumCulled=false;
  tmpC.setRGB(1,1,1);tails.setColorAt(0,tmpC);scene.add(tails);
  hero.scale.setScalar(1.45);scene.add(hero);

  /* ---------- Ombres : bibliothèque de formes ---------- */
  const icoGeo=new THREE.IcosahedronGeometry(1,3),icoLo=new THREE.IcosahedronGeometry(1,1),coneGeo=new THREE.ConeGeometry(1,1,5),torGeo=new THREE.TorusGeometry(1,.06,6,28),eyeGeo=new THREE.SphereGeometry(1,10,8),octGeo=new THREE.OctahedronGeometry(1,0),
    arcGeo=new THREE.TorusGeometry(1,.09,5,14,Math.PI*.7),cylGeo=cylG;
  const mBone=new THREE.MeshBasicMaterial({color:0xece4d2}),mBlack=new THREE.MeshBasicMaterial({color:0x07050c}),mGold=new THREE.MeshBasicMaterial({color:hdr(2.4,1.7,.5)}),
    mMetal=new THREE.MeshLambertMaterial({color:0x6a5a3a}),mFlame=new THREE.MeshBasicMaterial({color:hdr(2.6,.8,.15),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}),
    mBeak=new THREE.MeshBasicMaterial({color:0xd8452c});
  function enemyMat(col=0x1a0e30){
    const m=new THREE.MeshLambertMaterial({color:col,emissive:0x000000});
    m.userData={rim:{value:.6},rimCol:{value:new THREE.Color(.5,.22,.95)}};
    m.onBeforeCompile=sh=>{sh.uniforms.uT=T;sh.uniforms.uRim=m.userData.rim;sh.uniforms.uRimCol=m.userData.rimCol;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>',`vec3 transformed=vec3(position);float ph=modelMatrix[3][0]*.7+modelMatrix[3][2]*.9;
          float w=sin(uT*3.+position.y*4.+ph)*.075+sin(uT*5.3+position.x*5.+ph)*.05;transformed+=normal*w;`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uRim;uniform vec3 uRimCol;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rim=pow(clamp(1.-dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),4.2);totalEmissiveRadiance+=uRimCol*rim*uRim;')};
    return m}
  const KNOWN=new Set(['rodeur','mini','tireur','fendu','sapeur','spectre','pulsar','brute','boss','faucheur']);
  const EN=new Map(),dying=[];
  function makeEnemy(e){
    const type=e.type,boss=type==='boss',r=e.r/U*1.35,known=KNOWN.has(type),bc=BOSSCOL[bossStyle],mat=enemyMat(boss?bc.body:0x1a0e30),
      g=new THREE.Group(),anim=[],eyes=[],own=[],er=hexRGB(e.eye||'#ff5c93');
    const acc=new THREE.MeshBasicMaterial({color:hdr(er[0]*2.2,er[1]*2.2,er[2]*2.2)});own.push(acc);
    const add=(geo,m,x,y,z,sx,sy,sz,sh)=>{const o=new THREE.Mesh(geo,m);o.position.set(x*r,y*r,z*r);o.scale.set(sx*r,(sy===undefined?sx:sy)*r,(sz===undefined?sx:sz)*r);o.castShadow=!!sh;g.add(o);return o};
    const spike=(n,len,wid,ringR,ang0=0,up=.5,m=mat)=>{for(let i=0;i<n;i++){const a=ang0+i*TAU/n,c=new THREE.Mesh(coneGeo,m);
      c.scale.set(wid*r,len*r,wid*r);c.position.set(-Math.cos(a)*ringR*.5*r,up*r*.9+len*r*.35,Math.sin(a)*ringR*r);c.rotation.z=Math.cos(a)*.35;c.rotation.x=-Math.sin(a)*.35;g.add(c)}};
    const chain=(n,x0,y0,len,rad,ph,amp)=>{const a=[];for(let i=0;i<n;i++)a.push(add(icoLo,mat,0,0,0,1));
      anim.push(t=>{for(let i=0;i<n;i++){const k=(i+1)/n;a[i].position.set((-x0-(i+1)*len)*r,(y0-k*.12)*r+Math.sin(t*4-i*.9+ph)*amp*r*k,Math.sin(t*3.1-i*.8+ph)*amp*.7*r*k);a[i].scale.setScalar(r*rad*(1-k*.7))}});return a};
    const orbit=(m,rad,sp,ph,yy,bob)=>anim.push(t=>{const a=t*sp+ph;m.position.set(Math.cos(a)*rad*r,yy*r+Math.sin(t*2+ph)*bob*r,Math.sin(a)*rad*r)});
    const horn=(sz,x,y,z,rx,rz,len,wid)=>{const h=add(coneGeo,mat,x,y,z*sz,wid,len,wid);h.rotation.set(rx*sz,0,rz);return h};
    let n=2,ey=.66,ex=.62,eSpan=.55,sc=[1,.9,1],base=boss?bc.rim:[.5,.22,.95];
    if(!known)base=[er[0]*.55+.2,er[1]*.55+.1,er[2]*.55+.35];
    if(boss){
      sc=[1,1,1];n=3;ey=.7;eSpan=.55;
      const b=add(icoGeo,mat,0,0,0,1,1,1,true);void b;
      add(torGeo,new THREE.MeshBasicMaterial({color:hdr(er[0]*2.4,er[1]*2.4,er[2]*2.4),transparent:true,opacity:.7}),0,-.78,0,1.9,1.9,1.9).rotation.x=Math.PI/2;g.children[g.children.length-1].name='ring';
      if(bossStyle==='bambou'){ // Tengu : bec, chapeau, grandes ailes de plumes
        n=2;const beak=add(coneGeo,mBeak,.98,.02,0,.3,.95,.3);beak.rotation.z=-Math.PI/2;
        add(cylGeo,mBlack,.05,1.02,0,.38,.14,.38);const tk=add(coneGeo,mBlack,.05,1.2,0,.2,.22,.2);void tk;
        const wings=[];for(const s of[-1,1]){const wg=new THREE.Group();wg.position.set(-.2*r,.35*r,s*.85*r);g.add(wg);
          for(let i=0;i<6;i++){const f=new THREE.Mesh(coneGeo,i%2?mat:mBlack);const L=r*(1.5+(i%3)*.35);f.scale.set(r*.17,L,r*.07);f.position.set(-.1*r*i,L*.5*Math.cos(i*.28)+.05*r,s*L*.5*Math.sin(i*.34));f.rotation.x=s*(.35+i*.28);f.rotation.z=.25;wg.add(f)}
          wings.push({wg,s})}
        anim.push((t,e2)=>{const att=e2.st==='wind'||e2.st==='charge'?1:0;for(const w of wings)w.wg.rotation.x=w.s*(Math.sin(t*(att?7:2.2))*(att?.3:.5)+.1)});
        for(let i=0;i<3;i++){const lf=add(octGeo,new THREE.MeshBasicMaterial({color:hdr(.5,2.2,.8),transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}),0,0,0,.14,.05,.1);own.push(lf.material);orbit(lf,1.6,1.1,i*2.1,.25,.3)}}
      else if(bossStyle==='erables'){ // Oni : cornes, crocs, crinière de braise, massue
        const hn=[];for(const s of[-1,1]){const h=add(coneGeo,mat,.3,.95,s*.42,.2,1.05,.2);h.rotation.set(s*.5,0,-.35);h.castShadow=true;
          const tp=add(eyeGeo,mFlame,.12,1.65,s*.72,.12,.12,.12);hn.push(tp);
          const tu=add(coneGeo,mBone,.72,-.18,s*.3,.1,.4,.1);tu.rotation.set(s*.1,0,.45);
          const sh=add(icoLo,mat,-.05,.35,s*1.0,.5,.45,.5,true);void sh}
        const mane=[];for(let i=0;i<8;i++){const fl=add(coneGeo,mFlame,-.7,.35+Math.cos(i*.9)*.35,(i-3.5)*.26,.2,1.0,.2);fl.rotation.z=Math.PI/2+.4;mane.push(fl)}
        const club=new THREE.Group();club.position.set(.2*r,.25*r,1.35*r);g.add(club);
        const sh=new THREE.Mesh(coneGeo,new THREE.MeshLambertMaterial({color:0x2a1a14}));sh.scale.set(r*.34,r*1.7,r*.34);sh.rotation.z=Math.PI;sh.position.y=r*.6;club.add(sh);
        for(let i=0;i<7;i++){const sp=new THREE.Mesh(coneGeo,mMetal);sp.scale.set(r*.09,r*.22,r*.09);const a=i*2.4;sp.position.set(Math.cos(a)*r*.3,r*(.9+(i%4)*.18),Math.sin(a)*r*.3);sp.rotation.set(Math.sin(a)*1.3,0,-Math.cos(a)*1.3);club.add(sp)}
        anim.push((t,e2)=>{club.rotation.z=-.25+Math.sin(t*1.7)*.08-(e2.st==='wind'?.9:0)+(e2.st==='charge'?1.0:0);for(let i=0;i<mane.length;i++){mane[i].scale.y=r*(1+.25*Math.sin(t*9+i*1.3));}hn.forEach(h=>h.scale.setScalar(r*(.12+.03*Math.sin(t*8))))})}
      else{ // Kage no Ō : couronne de pointes, jupe d'ombre, halo doré, mains spectrales
        const sk=add(coneGeo,mat,0,-.78,0,1.25,1.7,1.25,true);void sk;
        spike(9,.75,.14,.7,0,.75);spike(5,.5,.12,1.05,.3,-.2);
        const hl=add(torGeo,mGold,-.6,.55,0,1.7,1.7,1.7);hl.rotation.y=Math.PI/2;anim.push(t=>{hl.rotation.z=t*.6});
        for(let i=0;i<4;i++){const hd=new THREE.Group();const pm=new THREE.Mesh(eyeGeo,mat);pm.scale.setScalar(r*.28);hd.add(pm);
          for(let k=-1;k<=1;k++){const fg=new THREE.Mesh(coneGeo,mat);fg.scale.set(r*.07,r*.34,r*.07);fg.position.set(r*.26,r*.02,k*r*.13);fg.rotation.z=-Math.PI/2+k*.25;hd.add(fg)}g.add(hd);
          anim.push(t=>{const a=t*.8+i*Math.PI/2;hd.position.set(Math.cos(a)*1.75*r,(.1+Math.sin(t*1.6+i)*.25)*r,Math.sin(a)*1.75*r);hd.rotation.y=-a+Math.PI/2})}}
    }else if(type==='rodeur'||type==='mini'){
      sc=[1,.9,1];add(icoGeo,mat,0,0,0,sc[0],sc[1],sc[2],true);
      for(const s of[-1,1]){const h=add(coneGeo,mat,-.05,.78,s*.42,.22,.7,.22);h.rotation.set(s*.55,0,.1);anim.push(t=>{h.rotation.z=.1+Math.sin(t*5+s*2)*.12})}
      if(type==='rodeur'){chain(4,.8,.05,.42,.32,e.seed,.45);
        for(let i=-1;i<=1;i++){const fg=add(coneGeo,mBone,.9,-.28,i*.2,.07,.2,.07);fg.rotation.z=Math.PI}}
      else chain(2,.7,.05,.4,.28,e.seed,.3)}
    else if(type==='tireur'){
      sc=[.85,1.25,.85];n=1;ey=.5;ex=.78;add(icoGeo,mat,0,.1,0,.8,1.15,.8,true);
      add(coneGeo,mat,0,-.5,0,1.05,1.5,1.05);                      // pan de manteau
      const hd=add(coneGeo,mat,-.1,1.05,0,.8,1.15,.8);hd.rotation.z=.12;  // capuchon
      const mk=add(eyeGeo,mBone,.62,.5,0,.16,.42,.34);void mk;      // masque de porcelaine
      for(let i=0;i<3;i++){const o=add(octGeo,acc,0,0,0,.14,.14,.14);orbit(o,1.45,1.9,i*TAU/3,.55,.12)}}
    else if(type==='fendu'){
      n=2;sc=[1,.9,1];const hv=[];
      for(const s of[-1,1]){const h=add(icoGeo,mat,0,0,s*.4,.82,.92,.6,true);hv.push([h,s]);const sp=add(coneGeo,mat,-.1,.82,s*.55,.17,.55,.17);sp.rotation.x=s*.4;hv.push([sp,s])}
      const cr=add(boxG,acc,.05,0,0,.07,1.5,.25);
      anim.push(t=>{const k=Math.sin(t*3.2+e.seed);for(const[m,s]of hv){m.position.z=(s*(.4+.06*k)*r)*(m.geometry===icoGeo?1:1.35);}cr.scale.x=r*(.07+.04*k*k)})}
    else if(type==='sapeur'){
      sc=[1.12,.85,1.12];add(icoGeo,mat,0,0,0,sc[0],sc[1],sc[2],true);
      const bd=add(torGeo,mMetal,0,-.05,0,1.12,1.12,1.12);bd.rotation.x=Math.PI/2;bd.scale.z=r*3;
      const c=add(coneGeo,mat,0,1.25,0,.18,.7,.18);void c;
      const fu=new THREE.Mesh(eyeGeo,new THREE.MeshBasicMaterial({color:0xffa030}));own.push(fu.material);fu.scale.setScalar(r*.2);fu.position.set(0,r*1.62,0);fu.name='fuse';g.add(fu);
      const lg=[-1,1].map(s=>add(coneGeo,mat,.1,-.9,s*.45,.2,.4,.2));lg.forEach(l=>l.rotation.z=Math.PI);
      anim.push((t,e2)=>{const run=e2.st==='walk'?1:0;lg.forEach((l,i)=>{l.position.x=(.1+Math.sin(t*14+i*Math.PI)*.35*run)*r})})}
    else if(type==='spectre'){
      sc=[.78,1.4,.78];mat.transparent=true;mat.opacity=.92;ey=.75;
      add(icoGeo,mat,0,.15,0,.78,1.1,.78,true);
      const tl=add(coneGeo,mat,0,-.85,0,.75,1.6,.75);tl.rotation.z=Math.PI;
      const arms=[-1,1].map(s=>add(coneGeo,mat,.55,-.1,s*.55,.14,.8,.14));
      anim.push(t=>{arms.forEach((a,i)=>{a.rotation.z=-1.1+Math.sin(t*3+i*2)*.25;a.rotation.x=(i?1:-1)*.4})});
      add(eyeGeo,mBlack,.66,.2,0,.14,.26,.2)}                       // bouche béante
    else if(type==='pulsar'){
      n=1;sc=[1.05,.95,1.05];add(icoGeo,mat,0,0,0,sc[0],sc[1],sc[2],true);
      for(const k of[1.55,2.0]){const t=new THREE.Mesh(torGeo,new THREE.MeshBasicMaterial({color:0xff6ad0,transparent:true,opacity:.5}));own.push(t.material);t.scale.setScalar(r*k);t.rotation.x=Math.PI/2;t.name='ring';g.add(t)}
      for(let i=0;i<4;i++){const o=add(octGeo,acc,0,0,0,.14,.3,.14);orbit(o,1.25,1.3,i*TAU/4,.1,.2)}
      const core=add(eyeGeo,acc,0,0,0,.4,.4,.4);anim.push(t=>{core.scale.setScalar(r*(.4+.1*Math.sin(t*4+e.seed)))})}
    else if(type==='brute'){
      n=2;add(icoGeo,mat,0,-.05,0,1.1,.95,1.1,true);
      const hd=add(icoGeo,mat,.55,.72,0,.55,.5,.55,true);void hd;
      for(const s of[-1,1]){const sh=add(icoLo,mat,-.05,.45,s*.98,.55,.5,.5,true);void sh;
        const fi=add(icoLo,mat,.2,-.1,s*1.15,.42,.42,.42);anim.push((t,e2)=>{fi.position.x=(.2+Math.sin(t*3+s)*.15+(e2.st==='wind'?-.5:e2.st==='charge'?.6:0))*r});
        const hr=add(coneGeo,mat,.55,1.1,s*.34,.17,.95,.17);hr.rotation.set(s*.35,0,.35);
        const tu=add(coneGeo,mBone,.9,.45,s*.28,.09,.36,.09);tu.rotation.set(s*.1,0,.5)}
      for(let i=0;i<5;i++){const sp=add(coneGeo,mat,-.8,.35+(i-2)*.05,(i-2)*.34,.14,.5,.14);sp.rotation.z=1.1}
      ey=.72;ex=.84}
    else if(type==='faucheur'){
      n=2;ey=.55;add(icoGeo,mat,0,0,0,.9,1.1,.9,true);add(coneGeo,mat,0,-.55,0,1.0,1.4,1.0);
      const hd=add(coneGeo,mat,-.05,.95,0,.75,1.0,.75);hd.rotation.z=.18;
      const sc2=new THREE.Group();sc2.position.set(0,0,r*1.05);g.add(sc2);
      const hdl=new THREE.Mesh(cylGeo,mBlack);hdl.scale.set(r*.04,r*1.5,r*.04);sc2.add(hdl);
      const bl=new THREE.Mesh(arcGeo,acc);bl.scale.setScalar(r*.75);bl.position.set(r*.38,r*.75,0);bl.rotation.z=1.9;sc2.add(bl);
      anim.push((t,e2)=>{sc2.rotation.x=Math.sin(t*5)*.25;sc2.rotation.z=.3+(e2.st==='wind'?-.7:0)})}
    else{ // style par défaut propre pour tout nouveau type : corps, cornes, queue de brume, esprit orbital, teinte tirée de la couleur des yeux
      add(icoGeo,mat,0,0,0,sc[0],sc[1],sc[2],true);
      for(const s of[-1,1]){const h=add(coneGeo,mat,-.05,.8,s*.42,.2,.62,.2);h.rotation.set(s*.5,0,.15)}
      chain(3,.75,.05,.4,.3,e.seed,.4);
      const o=add(octGeo,acc,0,0,0,.12,.12,.12);orbit(o,1.3,1.6,e.seed,.4,.15)}
    // élites : armure dorée, flammes de rage ou arc ; anneau doré
    if(e.elite){
      const t=new THREE.Mesh(torGeo,new THREE.MeshBasicMaterial({color:hdr(2.4,1.7,.5),transparent:true,opacity:.9}));own.push(t.material);t.scale.setScalar(r*1.5);t.rotation.x=Math.PI/2;t.position.y=r*.1;t.name='elite';g.add(t);
      if(e.elite==='blinde'){for(let i=0;i<5;i++){const a=i*TAU/5,pl=add(boxG,mMetal,Math.cos(a)*.85,.1+(i%2)*.2,Math.sin(a)*.85,.4,.34,.12,true);pl.rotation.y=-a+Math.PI/2;pl.castShadow=true;
          const ed=add(boxG,mGold,Math.cos(a)*.88,.1+(i%2)*.2,Math.sin(a)*.88,.42,.04,.14);ed.rotation.y=-a+Math.PI/2}}
      else if(e.elite==='furieux'){const fl=[];for(let i=0;i<6;i++){const f=add(coneGeo,mFlame,-.7,.2+(i%3)*.3,(i-2.5)*.28,.16,.8,.16);f.rotation.z=Math.PI/2+.5;fl.push(f)}
        anim.push(tt=>{fl.forEach((f,i)=>f.scale.y=r*(.8+.4*Math.sin(tt*11+i*1.7)))})}
      else{const bw=add(arcGeo,mGold,.5,.1,0,.9,.9,.9);bw.rotation.set(0,Math.PI/2,Math.PI/2+.4);
        const ar=add(coneGeo,mBone,.7,.1,0,.05,.45,.05);ar.rotation.z=-Math.PI/2;anim.push(tt=>{ar.position.x=r*(.65+.1*Math.sin(tt*6))})}}
    for(let i=0;i<n;i++){const m=new THREE.Mesh(eyeGeo,new THREE.MeshBasicMaterial({color:0xffffff}));own.push(m.material);
      const off=n===1?0:(i-(n-1)/2)*r*eSpan;m.position.set(r*ex,r*ey,off);const sz=eyeSize(e)*1.4;m.scale.set(sz*.6,sz*.75,sz);g.add(m);eyes.push(m)}
    g.userData={mat,eyes,r,own,anim,base,boss,big:boss||type==='brute',eye:er};scene.add(g);return g}
  function eyeSize(e){return(e.type==='boss'?.17:e.type==='brute'?.13:e.type==='pulsar'?.15:e.type==='tireur'?.11:.09)}
  function disposeEnemy(g){const u=g.userData;u.mat.dispose();for(const m of u.own)m.dispose()}
  function killDying(g){scene.remove(g);disposeEnemy(g)}

  const blastRings=[0,1,2].map(()=>{const m=new THREE.Mesh(ringPlane,ringMat());m.material.uniforms.uCol.value.setRGB(2.2,.9,.3);m.material.uniforms.uDash.value=1;m.material.uniforms.uW.value=.1;m.material.uniforms.uFill.value=.5;m.rotation.x=-Math.PI/2;m.visible=false;m.frustumCulled=false;scene.add(m);return m});
  const shieldU={uT:T,uA:{value:1}};
  const shield=new THREE.Mesh(new THREE.SphereGeometry(.62,24,16),new THREE.ShaderMaterial({uniforms:shieldU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    vertexShader:`varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform float uT;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
      vec3 p=vP*5.;float hx=abs(sin(p.x*3.1+p.y*1.7))*abs(sin(p.z*3.1-p.y*1.7))*abs(sin((p.x+p.z)*2.));float line=smoothstep(.5,.0,hx)*.35;
      float scan=smoothstep(.9,1.,sin(vP.y*9.-uT*3.))*.3;gl_FragColor=vec4(vec3(.4,1.3,1.9)*(f*.9+line*(.3+f)+scan+.07),1.);}`}));shield.visible=false;scene.add(shield);
  // projectiles ennemis : cœur blanc-chaud allongé + coque sombre (contraste sur sol clair) + halo coloré
  const NSH=420,shCore=new THREE.InstancedMesh(octGeo,new THREE.MeshBasicMaterial({color:0xffffff}),NSH),
    shShell=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshBasicMaterial({color:0x06040c,transparent:true,opacity:.62,depthWrite:false}),NSH);
  shCore.frustumCulled=shShell.frustumCulled=false;shCore.count=shShell.count=0;tmpC.setRGB(1,1,1);shCore.setColorAt(0,tmpC);scene.add(shShell,shCore);

  /* ---------- Post-traitement ---------- */
  const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4});
  const comp=new EffectComposer(R,rt);
  comp.addPass(new RenderPass(scene,cam));
  // purge : un pixel NaN/Inf (bug GPU) se propagerait par le bloom et noircirait l'écran
  comp.addPass(new ShaderPass({uniforms:{tDiffuse:{value:null}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b))c=vec4(0.);gl_FragColor=vec4(clamp(c.rgb,0.,40.),1.);}`}));
  const bloom=new UnrealBloomPass(new THREE.Vector2(512,288),.6,.72,.88);comp.addPass(bloom);
  const tilt=new ShaderPass({uniforms:{tDiffuse:{value:null},uRes:{value:new THREE.Vector2(1280,720)},uAmt:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 uRes;uniform float uAmt;varying vec2 vUv;
      void main(){float d=abs(vUv.y-.47);float b=smoothstep(.22,.54,d)*uAmt;vec2 px=b*vec2(1.)*2./uRes;vec4 c=texture2D(tDiffuse,vUv)*.2;
        for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 o=vec2(cos(a),sin(a));c+=texture2D(tDiffuse,vUv+o*px*3.)*.1;}if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b))c=vec4(0.);gl_FragColor=c;}`});
  comp.addPass(tilt);comp.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},uTime:{value:0},uHurt:{value:0},uDim:{value:0},uSh:{value:new THREE.Vector3(.88,.95,1.14)},uHi:{value:new THREE.Vector3(1.08,1,.9)},uSat:{value:1.14},uVig:{value:.5},uAb:{value:.012},uWhite:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,uHurt,uDim,uSat,uVig,uAb,uWhite;uniform vec3 uSh,uHi;varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 c=vUv-.5;float r=dot(c,c);vec3 col;
        col.r=texture2D(tDiffuse,vUv+c*r*uAb).r;col.g=texture2D(tDiffuse,vUv).g;col.b=texture2D(tDiffuse,vUv-c*r*uAb).b;
        float l=dot(col,vec3(.299,.587,.114));
        col=mix(col*uSh,col*uHi,smoothstep(.2,.75,l));
        col=mix(vec3(l),col,uSat-uDim*.7);
        col=col*col*(3.-2.*col)*.35+col*.65;                                   // courbe en S douce (contraste)
        float v=1.-smoothstep(.25,.95,length(c)*1.3);col*=mix(uVig,1.,v);
        col+=(hash(vUv*vec2(1280.,720.)+fract(uTime))-.5)*.05;
        col=mix(col,col*vec3(1.5,.35,.4),uHurt*smoothstep(.1,.55,length(c)));
        col+=uWhite*vec3(1.,.95,.85);
        gl_FragColor=vec4(clamp(col,0.,4.),1.);}`});
  comp.addPass(grade);

  /* ---------- API ---------- */
  const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.45),hit=new THREE.Vector3(),ndc=new THREE.Vector2();
  let pxH=720,cam3k=0,c3x=0,c3z=0,c3y=0,c3init=false;
  function resize(w,h,pr){
    R.setPixelRatio(pr);R.setSize(w,h,false);comp.setPixelRatio(pr);comp.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();
    pxH=h*pr;gMat.uniforms.uPx.value=pxH/(2*Math.tan(cam.fov*Math.PI/360));tilt.uniforms.uRes.value.set(w*pr,h*pr)}
  function updateMouse(){
    if(S.cam3)return;
    ndc.set(C.mouse.nx,C.mouse.ny);ray.setFromCamera(ndc,cam);
    if(ray.ray.intersectPlane(plane,hit)){C.mouse.x=hit.x*U+640;C.mouse.y=hit.z*U+365}}

  function rayDist(x,y,a,maxd){ // distance jusqu'au premier obstacle (pour borner le faisceau visible)
    const dx=Math.cos(a),dy=Math.sin(a);let best=maxd;
    for(const s of SEGS){const sx=s.x2-s.x1,sy=s.y2-s.y1,den=dx*sy-dy*sx;if(den>-1e-9&&den<1e-9)continue;
      const t=((s.x1-x)*sy-(s.y1-y)*sx)/den,u=((s.x1-x)*dy-(s.y1-y)*dx)/den;if(t>0&&u>=0&&u<=1&&t<best)best=t}
    return best}

  let lastNow=performance.now()/1000,prevHp=-1,prevShield=false,prevDead=false,whiteK=0,flashSeen=new WeakMap();
  const GOLD=[2.2,1.7,.7],WHITE=[2,2,2],VIOLET=[.9,.4,1.6];
  let ti_=0;const eSh=new THREE.Euler(0,0,0,'YXZ');
  const setTail=(x,y,z,s,c)=>{if(ti_>=NT)return;tmpV.set(x,y,z);tmpS.setScalar(s);tmpQ.identity();tmpM.compose(tmpV,tmpQ,tmpS);tails.setMatrixAt(ti_,tmpM);tails.setColorAt(ti_,c);ti_++};

  function render(){
    const ST=C.ST,E=C.E,SH=C.SH,PK=C.PK,PT=C.PT,ZN=C.ZN,RG=C.RG,FL=C.FL,time=S.t;gn=0;T.value=time;
    const nowS=performance.now()/1000,dt=clamp(nowS-lastNow,0,.05);lastNow=nowS;
    const dim=S.dim,dead=P.dead&&S.deadT>1.2;

    // caméra : légère dérive vers l'héroïne + secousses lissées (bruit sinusoïdal, plus doux que l'aléatoire pur) et léger roulis
    const fx_=X(P.x)*.1,fz=Z(P.y)*.14;
    const sh=S.shake*.012,tn=nowS*57;
    cam3k+=((S.cam3?1:0)-cam3k)*(1-Math.exp(-dt*5));if(Math.abs(cam3k-(S.cam3?1:0))<.002)cam3k=S.cam3?1:0;
    const ek=cam3k*cam3k*(3-2*cam3k);
    // 3e personne : caméra derrière l'épaule, cap lissé sur le regard, on vise le point du sol à ~7 unités devant
    if(!c3init||Math.abs(c3x-X(P.x))>6){c3x=X(P.x);c3z=Z(P.y);c3init=true}
    c3x+=(X(P.x)-c3x)*(1-Math.exp(-dt*10));c3z+=(Z(P.y)-c3z)*(1-Math.exp(-dt*10));
    const yw=S.cam3?S.yaw:P.aim,cy=Math.cos(yw),sy=Math.sin(yw);
    const tx3=c3x-cy*7.2,ty3=4.9+(P.dashT>0?-.4:0),tz3=c3z-sy*7.2,lx3=c3x+cy*6.4,lz3=c3z+sy*6.4;
    const bx=camBase.x+fx_,by=camBase.y,bz=camBase.z+fz*.6;
    cam.position.set(lerp(bx,tx3,ek)+(Math.sin(tn*1.3)+Math.sin(tn*2.9+1))*.5*sh,lerp(by,ty3,ek)+(Math.sin(tn*1.7+2)+Math.sin(tn*3.3))*.5*sh,lerp(bz,tz3,ek)+(Math.sin(tn*2.3+4)+Math.sin(tn*1.1))*.5*sh);
    cam.lookAt(lerp(camLook.x+fx_,lx3,ek),lerp(0,.35,ek),lerp(camLook.z+fz,lz3,ek));cam.rotateZ(Math.sin(tn*1.9)*S.shake*.0007);
    const fv=lerp(30,64,ek);if(Math.abs(cam.fov-fv)>.01){cam.fov=fv;cam.updateProjectionMatrix();gMat.uniforms.uPx.value=pxH/(2*Math.tan(fv*Math.PI/360))}
    tilt.uniforms.uAmt.value=1-.85*ek;cam.updateMatrixWorld();

    // héroïne
    const px=X(P.x),pz=Z(P.y),bob=Math.sin(P.flick*4)*.07,ca=Math.cos(P.aim),sa=Math.sin(P.aim);
    hero.visible=!(P.dead&&S.deadT>.5)&&!(P.inv>0&&((P.flick*18)|0)%2&&!P.dashT);
    hero.position.set(px,.78+bob+(P.dashT>0?.05:0),pz);hero.rotation.y=-P.aim;hero.rotation.z=Math.sin(P.flick*4)*.04-(P.dashT>0?.25:0);
    // oreilles expressives, clignement, regard vers l'ombre la plus proche
    let nearA=null,nearD=1e9;for(const e of E){if(e.spawn>0)continue;const d=(e.x-P.x)*(e.x-P.x)+(e.y-P.y)*(e.y-P.y);if(d<nearD){nearD=d;nearA=Math.atan2(e.y-P.y,e.x-P.x)}}
    const look=nearA===null?0:clamp(angDiff(nearA,P.aim),-.7,.7),blink=(time%3.3)<.12?.15:1,danger=nearD<150*150?1:0,sp2=Math.hypot(P.vx||0,P.vy||0);
    for(const{eg,s}of ears){eg.rotation.x=s*(.35+(P.firing?.12:0)+.1*Math.sin(time*7+s*3)*(sp2>20?.3:1)*.5);eg.rotation.z=.1+(P.dashT>0?.9:0)+(sp2>20?.15:0)-.1*danger+.05*Math.sin(time*1.7+s)}
    for(const ey of eyesH){ey.scale.y=blink;ey.position.z=Math.sign(ey.position.z||1)*.13+look*.035}
    // lanterne qui se balance (ressort amorti), perche reliée à l'épaule
    lt.set(px+ca*.85,.95+bob,pz+sa*.85);if(!lanInit||lp.distanceTo(lt)>3){lp.copy(lt);lv.set(0,0,0);lanInit=true}
    tmpV.copy(lt).sub(lp).multiplyScalar(110*dt);lv.add(tmpV);lv.multiplyScalar(Math.exp(-7*dt));lp.addScaledVector(lv,dt);
    lanG.position.copy(lp);lanG.position.y+=Math.sin(time*2.3)*.015;lanG.rotation.set(clamp(lv.z*.18,-.6,.6),0,clamp(-lv.x*.18,-.6,.6));lanG.scale.setScalar(1.3);lanG.visible=hero.visible;
    tmpV.set(px+ca*.28,.88+bob,pz+sa*.28);tmpW.copy(lp).sub(tmpV);const pl=tmpW.length();pole.visible=hero.visible;pole.position.copy(tmpV).addScaledVector(tmpW,.5);pole.scale.set(1,pl,1);pole.quaternion.setFromUnitVectors(UP,tmpW.normalize());
    // queues
    ti_=0;
    if(hero.visible){
      const tc=[1.7,.85,.3],tp=[2.3,2.0,1.5];
      P.tail.forEach((t,i)=>{const k=1-i/P.tail.length;tmpC.setRGB(lerp(tc[0],tp[0],1-k),lerp(tc[1],tp[1],1-k),lerp(tc[2],tp[2],1-k));
        setTail(X(t.x),.4+bob*.5+Math.sin(time*5+i)*.04,Z(t.y),.07+k*.28,tmpC)});
      for(const s of[-1,1])for(let i=0;i<6;i++){const k=i/5,back=.35+i*.17,side=s*(.12+k*.38)*(1+.35*Math.sin(time*3+i*.7+s)),yy=.55+k*.32+Math.sin(time*4+i*.8+s*2)*.05;
        tmpC.setRGB(lerp(1.5,2.4,k),lerp(.75,2.0,k),lerp(.3,1.6,k));
        setTail(px-ca*back-sa*side,yy+bob*.4,pz-sa*back+ca*side,.2-k*.1,tmpC)}}
    tails.count=ti_;tails.instanceMatrix.needsUpdate=true;if(tails.instanceColor)tails.instanceColor.needsUpdate=true;
    glow(px,.9,pz,1.0,[1.2,.8,.4],.25*(hero.visible?1:0));
    if(hero.visible){glow(lp.x,lp.y,lp.z,.9,[1.6,1.0,.5],.9);glow(lp.x,lp.y,lp.z,2.2,[1.4,.8,.35],.16+.04*Math.sin(time*9))}
    // étincelles de la lanterne
    if(hero.visible&&Math.random()<dt*6)emit(lp.x,lp.y,lp.z,(Math.random()-.5)*.4,.5+Math.random()*.4,(Math.random()-.5)*.4,.9,.09,[1.5,1,.45],0,.4);
    // blessure / voile brisé
    if(prevHp>=0&&P.hp<prevHp){burst(px,.9,pz,22,3.2,.6,.14,[2,.7,.4],.8,-2);whiteK=.12}
    if(prevShield&&!P.shield&&!P.dead){burst(px,.9,pz,30,4,.7,.13,[.5,1.5,2],.8,-2)}
    if(P.dead&&!prevDead)burst(px,.9,pz,50,4,1.3,.16,[2,1.5,.7],1.2,-1);
    prevHp=P.hp;prevShield=!!P.shield;prevDead=!!P.dead;

    // halo : lumière + anneau runique au sol
    const hf=.8+.2*(P.hp/ST.maxHp),flick=1+.035*Math.sin(P.flick*9)+.02*Math.sin(P.flick*23);
    const hr=ST.haloR*dim*hf*flick/U;
    halo.position.set(px,2.0,pz);halo.distance=hr*1.9+1;halo.intensity=dead?0:19*hf*flick*Math.max(.75,dim)*(1+.2*S.beatK*(1+.3*S.tier));
    haloRing.visible=!dead&&hero.visible;haloRing.position.set(px,.065,pz);haloRing.scale.setScalar(Math.max(.1,hr));
    haloRing.material.uniforms.uCol.value.setRGB(1.5,1.0,.5);haloRing.material.uniforms.uA.value=.5+.15*Math.sin(time*3)+.3*S.beatK;haloRing.scale.multiplyScalar(1+.035*S.beatK);
    const beam=P.firing&&!P.dead&&S.mode==='play',offs=ST.beams,br=ST.beamRange*dim;
    const crit=!!P.critOn;
    const cols=offs.length>1?[[1,.55,.75],[1,.9,.62],[.55,.85,1]]:[crit?[1,.97,.85]:[1,.92,.66]];
    for(let i=0;i<3;i++){
      const s=spots[i],b=beams[i],m=beamMats[i],cs=caustics[i];
      if(i<offs.length){const a=P.aim+offs[i],c=cols[i];s.position.set(px,1.45,pz);
        s.target.position.set(px+Math.cos(a)*6,.05,pz+Math.sin(a)*6);s.angle=Math.min(1.4,ST.beamAng*1.05);s.distance=br/U*1.12;
        s.color.setRGB(c[0],c[1],c[2]);
        const tgt=beam?(offs.length>1?52*ST.beamMul/.62:70)*(crit?1.25:1):0;s.intensity=lerp(s.intensity,tgt,.35);
        const len=Math.max(.6,Math.min(br,rayDist(P.x,P.y,a,br))/U),w=Math.max(.05,Math.tan(Math.min(1.3,ST.beamAng))*len*1.05);
        b.visible=beam||m.uniforms.uA.value>.01;b.position.set(px,.95,pz);b.rotation.set(0,-a,0);b.scale.set(len,w,w);
        m.uniforms.uCol.value.setRGB(c[0],c[1],c[2]);m.uniforms.uA.value=lerp(m.uniforms.uA.value,beam?(crit?.42:.34):0,.25);
        const ua=m.uniforms.uA.value;
        // impact au sol : caustiques animées + étincelles
        cs.visible=ua>.02;if(cs.visible){const ex=px+Math.cos(a)*len,ez=pz+Math.sin(a)*len,cr=Math.max(.9,w*.9);cs.position.set(ex,.055,ez);cs.scale.set(cr*2,cr*2,1);causticMats[i].uniforms.uCol.value.setRGB(c[0]*1.4,c[1]*1.4,c[2]*1.4);causticMats[i].uniforms.uA.value=ua*2.2;
          glow(ex,.2,ez,.9+w*.3,c,.35*ua*2);if(beam&&Math.random()<dt*(crit?26:12))emit(ex,.15,ez,(Math.random()-.5)*2,1.2+Math.random()*1.5,(Math.random()-.5)*2,.4,.1,crit?[2.4,2.2,1.4]:[1.8,1.5,.8],-4,.6)}
        // poussière volumétrique et grains de lumière dans le faisceau
        if(ua>.04)for(let j=0;j<16;j++){const ph=j*.618+i*.31,tt=(ph+time*.07*(1+(j%3)*.4))%1,ss=tt*len,lat=Math.sin(ph*53+time*.5+j)*ss*Math.tan(Math.min(1.3,ST.beamAng))*.85;
          glow(px+Math.cos(a)*ss-Math.sin(a)*lat,.95+Math.sin(time*.8+j*2)*.35*tt,pz+Math.sin(a)*ss+Math.cos(a)*lat,.07+(j%3)*.03,c,Math.min(1,ua*3)*.7*Math.sin(tt*Math.PI))}
        if(beam)glow(px+Math.cos(a)*.7,.95,pz+Math.sin(a)*.7,.8,[c[0]*1.5,c[1]*1.5,c[2]*1.5],.55)}
      else{s.intensity=0;b.visible=false;cs.visible=false}}

    // lanternes de pierre
    LANT.forEach((l,i)=>{
      const lit=l.lit>=1,k=lit?1:Math.min(1,l.charge)*.6,f=1+.07*Math.sin(time*11+l.seed)+.04*Math.sin(time*23+l.seed*3);
      lanLights[i].intensity=lit?22*f*(ST.lanR/178)*(1+.16*S.beatK):(l.charge>.03?10*l.charge:0);lanLights[i].distance=ST.lanR/U*1.9*(lit?1:.6);
      if(lanMeshes[i])lanMeshes[i].chMat.emissiveIntensity=lerp(lanMeshes[i].chMat.emissiveIntensity,lit?2.2*f:k*1.4,.2);
      const fc2=C.MAP.theme.fire?[.9,1.6,1]:[1.6,1.0,.45];
      if(lit){glow(X(l.x),1.1,Z(l.y),2.0*f,fc2,.8);if(Math.random()<dt*5)emit(X(l.x)+(Math.random()-.5)*.3,1.2,Z(l.y)+(Math.random()-.5)*.3,0,.5,0,1.2,.08,fc2,0,.3)}
      if(!lit&&l.charge>.03)glow(X(l.x),1.1,Z(l.y),1.2*l.charge+.3,[1.4,.9,.5],.7*l.charge)});

    // flashs
    const fls=FL.slice(-4);
    flashLights.forEach((p,i)=>{const f=fls[i];if(!f){p.intensity=0;return}const t=f.t/f.m,Rr=f.grow?f.R*Math.min(1,t*1.6+.1):f.R;
      p.position.set(X(f.x),1.4,Z(f.y));p.intensity=(1-t)*f.pow*55;p.distance=Rr/U*1.6+1});
    // flash blanc très bref pour les gros flashs (mort de boss, pulsation) — léger
    let wmax=0;for(const f of FL)if(f.R>=700)wmax=Math.max(wmax,(1-f.t/f.m)*f.pow*.16);whiteK=Math.max(0,whiteK-dt);

    // ombres
    const alive=new Set();let si=0;
    for(const e of E){
      // sceau d'invocation au sol, même quand l'ombre n'est pas encore visible
      if(e.spawn>0&&si<sigils.length){const sg=sigils[si++],t=clamp(e.spawn/.9,0,1.8),rr=(e.r/U)*(1.5+t*1.2);sg.visible=true;sg.position.set(X(e.x),.07,Z(e.y));sg.scale.setScalar(Math.max(.2,rr*(e.type==='boss'?2.2:1)));
        const bc2=hexRGB(e.eye||'#b98aff');sg.material.uniforms.uCol.value.setRGB(bc2[0]*1.2+.3,bc2[1]*.8+.15,bc2[2]*1.2+.5);sg.material.uniforms.uA.value=clamp(1.2-t*.5,0,1)}
      if(e.spawn>0&&e.spawn>.85)continue;alive.add(e);
      let g=EN.get(e);if(!g){g=makeEnemy(e);EN.set(e,g)}
      const u=g.userData,k=e.spawn>0?clamp(1-e.spawn/.9,.01,1):1,r=u.r,face=Math.atan2(P.y-e.y,P.x-e.x);
      const fade=e.st==='fade'?Math.max(.04,e.stT/.5):1,ch=e.st==='charge'?1:0,wd=e.st==='wind'?1:0,heavy=u.boss||e.type==='brute';
      const yaw=(heavy&&(ch||wd)&&e.aim!==undefined)?e.aim:face;
      // apparition : l'ombre jaillit du sol en rebondissant
      const popK=e.spawn>0?(1-Math.pow(1-k,3))*(1+.18*Math.sin(k*9)*(1-k)):1;
      g.visible=true;g.position.set(X(e.x),r*.9+.12+Math.sin(e.t*2.4+e.seed)*.06+(e.type==='spectre'?.25:0)-(e.spawn>0?(1-k)*r*.9:0),Z(e.y));
      g.rotation.set(0,-yaw,(wd?.28:ch?-.32:0)*(heavy?1:.4));
      const stretch=1+ch*.18-wd*.08;
      g.scale.set(((.3+.7*popK)*fade*(e.elite==='blinde'?1.05:1))*stretch,((.3+.7*popK)*fade*(e.elite==='blinde'?1.05:1))*(1-ch*.08+wd*.06),((.3+.7*popK)*fade*(e.elite==='blinde'?1.05:1))*(1-ch*.1));
      const m=u.mat,mu=m.userData;
      mu.rim.value=(e.lit?1.3:.5)*(e.stun>0?.4:1)*(u.boss&&e.inv>0?2.2:1)*(1+(wd?1.2:0)+(ch?.8:0));
      const bs=u.base;
      mu.rimCol.value.setRGB(e.burn>0?1:e.lit?1:e.elite?.95:bs[0],e.burn>0?.4:e.lit?.82:e.elite?.62:bs[1],e.burn>0?.1:e.lit?.55:e.elite?.15:bs[2]);
      if(e.type==='spectre')m.opacity=e.st==='fade'?.25:.9;
      m.emissive.setRGB(e.flashT>0?.9:e.burn>0?.35+.15*Math.sin(time*20):wd?.18+.12*Math.sin(time*30):0,e.flashT>0?.85:e.burn>0?.12:wd?.02:0,e.flashT>0?.8:0);
      // impact : étincelles à l'arrivée d'un coup (flashT passe de 0 à >0)
      const was=flashSeen.get(e)||0;if(e.flashT>0&&!was){const wp=g.position;burst(wp.x,wp.y,wp.z,crit?9:4,2.4,.35,crit?.17:.1,crit?[2.4,2.2,1.4]:[2,1.5,.9],.3,-5);if(crit)glow(wp.x,wp.y+.2,wp.z,1.6,[2.4,2.2,1.5],.9)}flashSeen.set(e,e.flashT>0?1:0);
      g.children.forEach(o=>{if(o.name==='ring')o.rotation.z=time*1.4*(o.scale.x>2.5?-1:1);else if(o.name==='elite')o.rotation.z=-time*2});
      for(const f of u.anim)f(time,e,k);
      if(e.st==='fuse'){const fl=.5+.5*Math.sin(time*50);glow(X(e.x),r*.9+.2,Z(e.y),r*5,[2,.9,.2],.45+.45*fl);const fz2=g.getObjectByName('fuse');if(fz2)fz2.material.color.setRGB(3,1.4+fl*2,.4);
        g.scale.multiplyScalar(1+.12*Math.sin(time*40))}
      const eb=u.eye,br_=(e.lit?1.9:1.15)*(e.stun>0?.4:1)*(u.boss&&e.inv>0?1.6:1)*(e.ex||1);
      u.eyes.forEach(m2=>{m2.material.color.setRGB(eb[0]*br_*2.4,eb[1]*br_*2.4,eb[2]*br_*2.4);m2.scale.y=eyeSize(e)*1.1*Math.max(.2,.65+.35*Math.sin(e.t*.9+e.seed))});
      u.eyes.forEach(m2=>{m2.getWorldPosition(tmpW);glow(tmpW.x,tmpW.y+.05,tmpW.z,eyeSize(e)*4.4*(e.ex||1)*(1+.3*S.beatK),eb,.6*br_)});
      // charge d'un tir : l'orbe se concentre devant l'ombre avant de partir
      if((e.type==='tireur'||u.boss||e.elite==='archer')&&e.st==='walk'&&typeof e.cd==='number'&&e.cd>0&&e.cd<.45){const q=1-e.cd/.45;tmpV.set(r*(1.1+(1-q)*.5),r*.5,0).applyAxisAngle(UP,-yaw);glow(g.position.x+tmpV.x,g.position.y+tmpV.y*.3,g.position.z+tmpV.z,r*(1.2+q*1.6),[eb[0]*2,eb[1]*2,eb[2]*2],.35+.6*q)}
      // aura de gardien : intensité accrue en phase avancée
      if(u.boss){const ph=e.phase||1;glow(X(e.x),r*.9,Z(e.y),r*(6+ph*1.2),[bs[0]*.9,bs[1]*.9,bs[2]*.9],.14+.05*ph);if(Math.random()<dt*(5+ph*3))emit(X(e.x)+(Math.random()-.5)*r*1.6,.3,Z(e.y)+(Math.random()-.5)*r*1.6,0,1+Math.random(),0,1.2,.14,[bs[0]*1.6,bs[1]*1.6,bs[2]*1.6],0,.4)}
      // brume de silhouette et traînée de fumée
      if(e.spawn>0){glow(X(e.x),.4,Z(e.y),r*3,[.4,.15,.8],.5);if(Math.random()<.6)emit(X(e.x)+(Math.random()-.5)*r*2.4,.1,Z(e.y)+(Math.random()-.5)*r*2.4,0,1.2+Math.random()*1.2,0,.6,.12,[bs[0]*1.5+.4,bs[1]*1.5,bs[2]*1.5+.5],0,.5)}
      else if(Math.random()<dt*(heavy?10:3)){emit(X(e.x)-Math.cos(yaw)*r*.6,.12,Z(e.y)-Math.sin(yaw)*r*.6,(Math.random()-.5)*.3,.4,(Math.random()-.5)*.3,.8,r*.28,[bs[0]*.8,bs[1]*.8,bs[2]*.8+.1],0,.6);
        if(ch)emit(X(e.x),.1,Z(e.y),(Math.random()-.5),.3,(Math.random()-.5),.5,r*.5,[1.2,1.0,.8],0,1)}
      glow(X(e.x),r*.9,Z(e.y),r*4.4,[bs[0]*.76,bs[1]*.72,bs[2]*.74],.11);
      if(e.elite)glow(X(e.x),r*1.8,Z(e.y),r*1.8+.3*Math.sin(time*4),[2.2,1.6,.5],.28)
    }
    // dissolution : l'ombre se fend en cendres lumineuses qui montent
    for(const[e,g]of EN)if(!alive.has(e)||e.dead){EN.delete(e);const u=g.userData,p=g.position,c=u.eye;
      u.dy={t:0,d:u.boss?1.4:u.big?.7:.5,s:g.scale.x,sc:u.big?1:0};dying.push(g);
      const n=u.boss?80:u.big?36:16;burst(p.x,p.y,p.z,n,u.boss?5:2.8,.9,u.boss?.3:.16,[c[0]*1.8+.3,c[1]*1.4+.1,c[2]*1.8+.4],1.2,-.4);
      burst(p.x,p.y,p.z,n>>1,u.boss?6:3.4,.7,.12,[2.2,1.8,1],.8,-2);
      if(dying.length>26)killDying(dying.shift())}
    for(let i=dying.length-1;i>=0;i--){const g=dying[i],d=g.userData.dy;d.t+=dt;const k=d.t/d.d;
      if(k>=1){killDying(g);dying.splice(i,1);continue}
      const s=d.s*(k<.2?1+.25*k/.2:Math.pow(1-(k-.2)/.8,1.6)*1.25);g.scale.set(s*(1+k*.2),s,s*(1+k*.2));g.position.y+=dt*1.2;
      g.userData.mat.emissive.setRGB(1,.9,.95).multiplyScalar(1-k);g.userData.mat.userData.rim.value=3*(1-k);
      g.userData.eyes.forEach(m=>m.visible=k<.5);
      const c=g.userData.eye,p=g.position;if(Math.random()<.9)emit(p.x+(Math.random()-.5)*g.userData.r,p.y+(Math.random()-.5)*g.userData.r,p.z+(Math.random()-.5)*g.userData.r,0,1.4+Math.random()*1.4,0,.7,.1+g.userData.r*.12,[c[0]*1.8+.3,c[1]*1.4+.1,c[2]*1.8+.4],0,.5);
      glow(p.x,p.y,p.z,g.userData.r*5*(1-k),[c[0]*1.5+.3,c[1]+.2,c[2]*1.5+.4],.4*(1-k))}
    for(;si<sigils.length;si++)sigils[si].visible=false;

    // télégraphes d'explosion des sapeurs
    let bi=0;for(const e of E){if(e.type==='sapeur'&&e.st==='fuse'&&bi<blastRings.length){const m=blastRings[bi++],t=1-e.stT/.75;m.visible=true;m.position.set(X(e.x),.1,Z(e.y));m.scale.setScalar(105/U);m.material.uniforms.uA.value=.3+.7*t*(.6+.4*Math.sin(time*40));
      const rg=1-Math.max(0,e.stT)/.75;m.material.uniforms.uW.value=.08+.3*rg}}
    for(;bi<blastRings.length;bi++)blastRings[bi].visible=false;
    // feux follets (orbite : flamme, traînée d'étincelles), voile hexagonal, lucioles
    if(S.mode==='play'||S.mode==='pause')for(const w of S.wp){if(!w)continue;const wx=X(w.x),wz=Z(w.y);
      glow(wx,.9,wz,1.0,[.6,1.5,1.8],.95);glow(wx,.9,wz,.34,[2,2.2,2.2],1);glow(wx,1.12+.05*Math.sin(time*14+w.x),wz,.5,[.7,1.8,2],.8);
      if(Math.random()<dt*22)emit(wx,.9,wz,(Math.random()-.5)*.5,.4+Math.random()*.4,(Math.random()-.5)*.5,.55,.14,[.5,1.4,1.8],0,.5)}
    shield.visible=!!P.shield&&!P.dead&&S.mode==='play';if(shield.visible){shield.position.set(px,.85,pz);const sp=1+.05*Math.sin(time*6);shield.scale.setScalar(sp);glow(px,.9,pz,1.5,[.4,1.1,1.5],.35)}
    for(const f of flies){const x=f.x+Math.sin(time*f.sp+f.ph)*1.4,z=f.z+Math.cos(time*f.sp*.8+f.ph)*1.2,a=.35+.65*Math.max(0,Math.sin(time*1.6+f.ph*3));glow(x,f.y+Math.sin(time*f.sp*2+f.ph)*.25,z,.34,f.col,a)}
    for(const s of stars){glow(s.x,s.y,s.z,s.s,[.8,.9,1.4],.35+.45*Math.sin(time*1.3+s.ph))}
    for(const c of chochin){const f=1+.08*Math.sin(time*9+c.seed)+.05*Math.sin(time*21+c.seed*2);glow(c.x,c.y,c.z,1.1*f,[c.col[0],c.col[1],c.col[2]],.5)}
    // télégraphes de charge / d'attaque (toute ombre en préparation d'élan)
    let ti=0;for(const e of E){if((e.type==='brute'||e.type==='boss'||e.type==='faucheur')&&e.st==='wind'&&ti<tels.length){const t=1-e.stT/(e.type==='boss'?.9:.85),m=tels[ti++];
      m.visible=true;m.position.set(X(e.x),.06,Z(e.y));m.rotation.order='YXZ';m.rotation.set(-Math.PI/2,-e.aim,0);
      const len=(e.type==='boss'?820:e.type==='brute'?560:380)/U;m.scale.set(len,Math.max(.5,e.r*1.1/U),1);m.material.uniforms.uLen.value=len;m.material.uniforms.uA.value=.3+.9*clamp(t,0,1)}}
    for(;ti<tels.length;ti++)tels[ti].visible=false;

    // projectiles ennemis (et mines) : forme contrastée, coque sombre, halo coloré, traînée
    let ni=0;
    for(const o of SH){if(ni>=NSH)break;const rgb=hexRGB(o.c),ox=X(o.x),oz=Z(o.y),rr=Math.max(.14,(o.r||7)/U*1.35),vx=o.vx||0,vy=o.vy||0;
      if(o.mine){const armed=!(o.arm>0),bl=armed?.6+.4*Math.sin(time*14):.35+.2*Math.sin(time*6);
        tmpQ.setFromEuler(tmpE.set(time*.8,time*1.1,0));tmpV.set(ox,.55,oz);tmpS.setScalar(rr*1.2);tmpM.compose(tmpV,tmpQ,tmpS);shCore.setMatrixAt(ni,tmpM);tmpC.setRGB(2.6*bl,1.5*bl,.3);shCore.setColorAt(ni,tmpC);
        tmpS.setScalar(rr*1.9);tmpM.compose(tmpV,tmpQ,tmpS);shShell.setMatrixAt(ni,tmpM);ni++;
        glow(ox,.55,oz,rr*5,[2.2,1.2,.3],.5*bl);if(armed&&Math.random()<dt*3)emit(ox,.5,oz,(Math.random()-.5),.8,(Math.random()-.5),.5,.1,[2,1.2,.4],0,.5);continue}
      const a=Math.atan2(vy,vx);eSh.set(time*8,-a,0);tmpQ.setFromEuler(eSh);
      tmpV.set(ox,.62,oz);tmpS.set(rr*1.5,rr*.8,rr*.8);tmpM.compose(tmpV,tmpQ,tmpS);shCore.setMatrixAt(ni,tmpM);tmpC.setRGB(rgb[0]*1.2+1.2,rgb[1]*1.2+1.2,rgb[2]*1.2+1.2);shCore.setColorAt(ni,tmpC);
      tmpS.setScalar(rr*1.55);tmpM.compose(tmpV,tmpQ,tmpS);shShell.setMatrixAt(ni,tmpM);ni++;
      glow(ox,.62,oz,rr*4.2,[rgb[0]*1.8,rgb[1]*1.8,rgb[2]*1.8],.8);glow(ox-vx/U*.06,.6,oz-vy/U*.06,rr*2.6,rgb,.35);glow(ox,.64,oz,rr*1.6,[2.4,2.4,2.4],.9)}
    shCore.count=shShell.count=ni;shCore.instanceMatrix.needsUpdate=shShell.instanceMatrix.needsUpdate=true;if(shCore.instanceColor)shCore.instanceColor.needsUpdate=true;
    // orbes d'âme, butin, zones, particules
    for(const k of PK){const f=1+.2*Math.sin(time*8+k.x);
      if(k.k==='e'){glow(X(k.x),.5,Z(k.y),.55*f,[1.4,.95,.4],.95);glow(X(k.x),.5,Z(k.y),.18,[2,1.8,1.2],1)}
      else{glow(X(k.x),.7,Z(k.y),1.1*f,[.5,1.4,.8],.9);glow(X(k.x),.7,Z(k.y),.3,[1.8,2,1.8],1)}}
    let zr=0;
    discs.forEach((d,i)=>{const z=ZN[i];if(!z){d.visible=false;return}const a=clamp(z.l/z.m*2,0,1),rgb=strRGB(z.c),friendly=!z.kind||z.kind==='light'||z.kind==='fire';
      d.visible=true;d.position.set(X(z.x),.04,Z(z.y));d.scale.setScalar(z.r/U*1.5);d.material.color.setRGB(rgb[0]*1.4,rgb[1]*1.4,rgb[2]*1.4);d.material.opacity=.55*a;
      glow(X(z.x),.35,Z(z.y),z.r/U*1.3,rgb,.5*a);
      // liseré net : lisible comme zone au sol (pointillé tournant pour les dangers)
      if(zr<zoneRings.length){const zrm=zoneRings[zr++];zrm.visible=true;zrm.position.set(X(z.x),.06,Z(z.y));zrm.scale.setScalar(z.r/U*(friendly?1:1.02));const uu=zrm.material.uniforms;
        uu.uCol.value.setRGB(rgb[0]*(friendly?1.6:2.2),rgb[1]*(friendly?1.6:.9),rgb[2]*(friendly?1.6:.9));uu.uA.value=(friendly?.55:.95)*a*(friendly?1:.75+.25*Math.sin(time*8));uu.uDash.value=friendly?0:1;uu.uW.value=friendly?.06:.1;uu.uFill.value=friendly?0:.25}});
    for(;zr<zoneRings.length;zr++)zoneRings[zr].visible=false;
    for(const q of PT){const a=clamp(q.l/q.m,0,1),rgb=hexRGB(q.c);glow(X(q.x),.55+(1-a)*.5,Z(q.y),Math.max(.06,q.s/U*2.6*(.4+.6*a)),[rgb[0]*1.6,rgb[1]*1.6,rgb[2]*1.6],a)}
    // anneaux/ondes de pulsation et éclairs de chaîne
    let ri=0,li=0;
    for(const r of RG){const t=r.t/r.m;
      if(r.line){const bo=bolts[li++];if(!bo)continue;const x0=X(r.x),z0=Z(r.y),x1=X(r.x2),z1=Z(r.y2),dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz)||.01,nx=-dz/len,nz=dx/len,sd=Math.floor(time*28);
        const rgb=r.c&&r.c.indexOf(',')>0?strRGB(r.c):[1,.9,.6];
        bo.mat.color.setRGB(rgb[0]*2.6,rgb[1]*2.6,rgb[2]*2.6);bo.mat.opacity=1-t;let px0=x0,pz0=z0;
        for(let k=0;k<NSEG;k++){const f=(k+1)/NSEG,jit=k===NSEG-1?0:(((Math.sin(sd*12.9898+k*78.233+r.x)*43758.5453)%1+1)%1-.5)*len*.16*Math.sin(f*Math.PI)*2,qx=x0+dx*f+nx*jit,qz=z0+dz*f+nz*jit,m=bo.ms[k];
          const sx=qx-px0,sz=qz-pz0;m.visible=true;m.position.set(px0+sx/2,.9,pz0+sz/2);m.rotation.set(0,-Math.atan2(sz,sx),0);m.scale.set(Math.hypot(sx,sz),1+(1-t)*2,1+(1-t)*3);
          glow(qx,.9,qz,.4*(1-t)+.1,[rgb[0]*2,rgb[1]*2,rgb[2]*2],.8*(1-t));px0=qx;pz0=qz}
        glow(x1,.9,z1,1.2*(1-t)+.2,[rgb[0]*2,rgb[1]*2,rgb[2]*2],.9*(1-t));continue}
      const m=rings[ri++];if(!m)continue;const e=1-Math.pow(1-t,3),rgb=strRGB(r.c),rad=Math.max(.01,r.max*e/U),big=(r.w||0)>=4;
      m.visible=true;m.position.set(X(r.x),.1,Z(r.y));m.scale.setScalar(rad);const uu=m.material.uniforms;uu.uCol.value.setRGB(rgb[0]*2,rgb[1]*2,rgb[2]*2);uu.uA.value=(1-t)*.95;uu.uW.value=big?.22:.1;uu.uFill.value=big?.12*(1-t):0;uu.uDash.value=0;
      // onde de choc : étincelles sur le front d'onde
      if(big&&t<.9){const ns=Math.min(26,6+(rad*2|0));for(let k=0;k<ns;k++){const aa=k*TAU/ns+r.max*.01;glow(X(r.x)+Math.cos(aa)*rad*.97,.25,Z(r.y)+Math.sin(aa)*rad*.97,.22*(1-t)+.05,[rgb[0]*2,rgb[1]*2,rgb[2]*2],.6*(1-t))}}}
    for(;ri<rings.length;ri++)rings[ri].visible=false;
    for(;li<bolts.length;li++)for(const m of bolts[li].ms)m.visible=false;
    stepFx(dt);

    // décor animé
    for(let i=0;i<NPET;i++){const p=pet[i];p.y-=p.sp*.016;p.x+=(Math.sin(time*.7+p.ph)*.5+.7)*.014;p.z+=Math.cos(time*.5+p.ph)*.006;p.ph+=.012;
      if(p.y<0.05){p.y=7+Math.random()*2;p.x=(Math.random()-.5)*34;p.z=(Math.random()-.5)*20}if(p.x>17)p.x=-17;
      tmpE.set(time*.8+p.ph,p.ph,time*.6);tmpQ.setFromEuler(tmpE);tmpV.set(p.x,p.y,p.z);tmpS.set(petSx,petSy,1);tmpM.compose(tmpV,tmpQ,tmpS);petals.setMatrixAt(i,tmpM)}
    petals.instanceMatrix.needsUpdate=true;
    mists.forEach((s,i)=>{s.position.x=((i*3+time*(.25+i*.035)+22)%44)-22;s.position.z=-8+((i*7)%17)+Math.sin(time*.2+i)*.8;s.material.opacity=.04+.02*Math.sin(time*.4+i*2)});
    fogU.uP.value.set(px,pz);

    gGeo.setDrawRange(0,gn);for(const a of['position','color','size','alpha'])gGeo.attributes[a].needsUpdate=true;
    grade.uniforms.uTime.value=time;grade.uniforms.uHurt.value=clamp(S.flash,0,.7);grade.uniforms.uDim.value=1-dim;
    grade.uniforms.uAb.value=.012+clamp(S.shake,0,30)*.00045;grade.uniforms.uWhite.value=Math.min(.35,wmax+whiteK);
    bloom.strength=.6+(S.mode==='title'?.1:0)+(crit&&beam?.08:0);
    comp.render()}

  buildMap(C.MAP);
  return{resize,render,updateMouse,setMap:buildMap,pick:()=>({x:C.mouse.x,y:C.mouse.y}),scene,cam,R}
}
