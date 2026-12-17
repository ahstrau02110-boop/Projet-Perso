/* ===================================================================
   Moteur graphique 3D de Hitomoshi (Three.js) — direction « HD-2D » :
   diorama nocturne, vraies lumières à ombres portées, brume, bloom,
   tilt-shift et étalonnage final.
   Le monde de jeu reste en pixels logiques (1280×720) ; 1 unité 3D = 40 px.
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
function mulberry(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const _c=new THREE.Color();
const hexCache={};
function hexRGB(h){if(hexCache[h])return hexCache[h];_c.set(h);return hexCache[h]=[_c.r,_c.g,_c.b]}
function strRGB(s){const a=s.split(',').map(Number);_c.setRGB(a[0]/255,a[1]/255,a[2]/255,THREE.SRGBColorSpace);return[_c.r,_c.g,_c.b]}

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

  // pétales qui tombent
  const NPET=80,petGeo=new THREE.PlaneGeometry(.15,.09),petMat=new THREE.MeshBasicMaterial({color:0xffb3c9,side:THREE.DoubleSide,transparent:true,opacity:.7,fog:true});
  const petals=new THREE.InstancedMesh(petGeo,petMat,NPET),pet=[];
  for(let i=0;i<NPET;i++)pet.push({x:(Math.random()-.5)*34,y:Math.random()*8,z:(Math.random()-.5)*20,ph:Math.random()*TAU,sp:.5+Math.random()*.8});
  scene.add(petals);
  // brume basse (texture blanche, teintée par la carte)
  const mistTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const m=c.getContext('2d'),g=m.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,.5)');g.addColorStop(.55,'rgba(255,255,255,.18)');g.addColorStop(1,'rgba(255,255,255,0)');m.fillStyle=g;m.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
  const mists=[];for(let i=0;i<9;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:mistTex,transparent:true,opacity:.1,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    const sz=9+(i%3)*3;s.scale.set(sz,sz*.55,1);s.position.set(-16+i*4,.5+(i%3)*.25,-6+((i*7)%13));scene.add(s);mists.push(s)}

  /* ---------- Décor reconstructible : une carte = un thème, des obstacles, des arbres ---------- */
  const mapGroup=new THREE.Group();scene.add(mapGroup);
  const fc=document.createElement('canvas');fc.width=2560;fc.height=1440;
  const gtex=new THREE.CanvasTexture(fc);gtex.colorSpace=THREE.SRGBColorSpace;gtex.anisotropy=8;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(32,18),new THREE.MeshStandardMaterial({map:gtex,bumpMap:gtex,bumpScale:2.4,roughness:.82,metalness:.02}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const outerMat=new THREE.MeshStandardMaterial({color:0x0c1410,roughness:1});
  const outer=new THREE.Mesh(new THREE.PlaneGeometry(220,220),outerMat);
  outer.rotation.x=-Math.PI/2;outer.position.y=-.03;outer.receiveShadow=true;scene.add(outer);

  function paintFloor(th,mid){
    const f=fc.getContext('2d');f.setTransform(2,0,0,2,0,0);f.clearRect(0,0,1280,720);const r=mulberry(th.seed||11),F=th.floor;
    const W=1280,H=720,inA=(x,y,m=0)=>x>A.x-m&&x<A.x+A.w+m&&y>A.y-m&&y<A.y+A.h+m;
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
    f.translate(640,365);
    for(const[rad,c,w]of[[132,.36,3],[118,.2,1.2],[72,.28,2.4]]){f.strokeStyle=`rgba(${F.seal},${c})`;f.lineWidth=w;f.beginPath();f.arc(0,0,rad,0,TAU);f.stroke()}
    f.strokeStyle=`rgba(${F.seal},.26)`;f.lineWidth=1.8;
    for(let k=0;k<8;k++){const a=k*TAU/8;f.beginPath();f.moveTo(Math.cos(a)*72,Math.sin(a)*72);f.lineTo(Math.cos(a+TAU/16)*132,Math.sin(a+TAU/16)*132);f.lineTo(Math.cos(a+TAU/8)*72,Math.sin(a+TAU/8)*72);f.stroke()}
    f.beginPath();for(let k=0;k<5;k++){const a=-Math.PI/2+k*TAU*2/5;f.lineTo(Math.cos(a)*100,Math.sin(a)*100)}f.closePath();f.stroke();
    f.restore();
    f.lineWidth=14;f.strokeStyle=`hsl(${F.h+10},14%,16%)`;f.strokeRect(A.x-7,A.y-7,A.w+14,A.h+14);
    f.lineWidth=2;f.strokeStyle='rgba(255,255,255,.12)';f.strokeRect(A.x-13,A.y-13,A.w+26,A.h+26);
    for(let i=0;i<260;i++){const x=r()*W,y=r()*H;f.fillStyle=`hsla(${F.fall[0]+r()*20},${F.fall[1]}%,${F.fall[2]+r()*20}%,${.25+r()*.4})`;f.beginPath();f.ellipse(x,y,3+r()*3,1.6+r()*1.6,r()*3,0,TAU);f.fill()}
    gtex.needsUpdate=true}

  const stoneMat=new THREE.MeshStandardMaterial({color:0x3f4560,roughness:.9,metalness:0});
  const redMat=new THREE.MeshStandardMaterial({color:0xa3342c,roughness:.5,metalness:.05});
  const bambooMat=new THREE.MeshStandardMaterial({color:0x4f8a4a,roughness:.55});
  const trunkMat=new THREE.MeshStandardMaterial({color:0x2a1a20,roughness:1});
  const blossomGeo=new THREE.IcosahedronGeometry(1,1);blossomGeo.userData.shared=true;
  const blossomMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.75,emissive:0x40142a,emissiveIntensity:.35});
  const toriiMat=new THREE.MeshStandardMaterial({color:0x160a0e,roughness:.6});
  const stalkGeo=new THREE.CylinderGeometry(.09,.12,1,6);stalkGeo.userData.shared=true;
  const lanMeshes=[];let flies=[];
  const treeR0=77;
  function clearMap(){
    mapGroup.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();if(o.isInstancedMesh)o.dispose()});
    while(mapGroup.children.length)mapGroup.remove(mapGroup.children[0]);lanMeshes.length=0}
  function buildMap(m){
    clearMap();const th=m.theme,treeR=mulberry(treeR0+m.id.length*13);
    // lumières ambiantes et ciel
    hemi.color.setHex(th.hemiSky);hemi.groundColor.setHex(th.hemiGnd);hemi.intensity=th.hemiI;
    moon.color.setHex(th.moon);moon.intensity=th.moonI;scene.fog.color.setHex(th.fog);scene.fog.density=th.fogD;scene.background.setHex(th.bg);outerMat.color.setHex(th.outer);
    stoneMat.color.setHex(th.stone);
    paintFloor(th,m.id);
    // obstacles
    for(const b of OBS){if(b.kind==='lantern')continue;
      const k=b.kind,h=k==='red'?.75:k==='wall'?1.9:k==='bamboo'?0:1.5,cx=X(b.x+b.w/2),cz=Z(b.y+b.h/2);
      if(k==='bamboo'){
        for(let i=0;i<4;i++){const hh=3.4+treeR()*2.2,a=i*TAU/4+treeR()*.6,d=i?.16+treeR()*.08:0;
          const st=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,hh,7),bambooMat);st.position.set(cx+Math.cos(a)*d,hh/2,cz+Math.sin(a)*d);st.rotation.z=(treeR()-.5)*.08;st.castShadow=st.receiveShadow=true;mapGroup.add(st);
          for(let j=1;j<4;j++){const nd=new THREE.Mesh(new THREE.TorusGeometry(.14,.025,5,8),bambooMat);nd.rotation.x=Math.PI/2;nd.position.set(st.position.x,hh*j/4,st.position.z);mapGroup.add(nd)}}
        continue}
      const mat=k==='red'?redMat:k==='wall'?stoneMat:stoneMat;
      const mm=new THREE.Mesh(new THREE.BoxGeometry(b.w/U,h,b.h/U),mat);mm.position.set(cx,h/2,cz);mm.castShadow=mm.receiveShadow=true;mapGroup.add(mm);
      if(k!=='red'){const cap=new THREE.Mesh(new THREE.BoxGeometry(b.w/U+.14,.14,b.h/U+.14),stoneMat);cap.position.set(cx,h+.07,cz);cap.castShadow=true;mapGroup.add(cap)}}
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
      mapGroup.add(g);lanMeshes.push({g,chMat});
      lanLights[i].position.set(X(l.x),1.1,Z(l.y));lanLights[i].color.setHex(th.fire?0xb8ffc0:0xffb465)});
    // torii monumental au nord
    if(th.torii){const torii=new THREE.Group();torii.position.set(0,0,Z(84)-.9);
      for(const sx of[-2.6,2.6]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.26,.32,4.4,14),redMat);p.position.set(sx,2.2,0);p.castShadow=p.receiveShadow=true;torii.add(p)}
      const kasa=new THREE.Mesh(new THREE.BoxGeometry(8.6,.34,.8),toriiMat);kasa.position.y=4.55;
      const kasa2=new THREE.Mesh(new THREE.BoxGeometry(7.2,.3,.62),redMat);kasa2.position.y=4.25;
      const nuki=new THREE.Mesh(new THREE.BoxGeometry(6.2,.3,.4),redMat);nuki.position.y=3.5;
      for(const mm of[kasa,kasa2,nuki]){mm.castShadow=true;torii.add(mm)}mapGroup.add(torii)}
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
    // pétales / feuilles, brume
    petMat.color.setHex(th.petal);
    mists.forEach(s=>{const c=th.mist.split(',').map(Number);s.material.color.setRGB(c[0]/255,c[1]/255,c[2]/255)});
    // lucioles
    flies=[];if(th.fire)for(let i=0;i<46;i++)flies.push({x:(Math.random()-.5)*30,z:(Math.random()-.5)*16,y:.4+Math.random()*2.2,ph:Math.random()*TAU,sp:.3+Math.random()*.6})}

  /* ---------- Particules lumineuses (un seul draw call, additif) ---------- */
  const GN=3600,gPos=new Float32Array(GN*3),gCol=new Float32Array(GN*3),gSiz=new Float32Array(GN),gAlp=new Float32Array(GN);let gn=0;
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

  /* ---------- Faisceau volumétrique, anneaux, zones, télégraphes ---------- */
  const beamGeo=(()=>{const g=new THREE.CylinderGeometry(0,1,1,28,1,true);g.translate(0,-.5,0);g.rotateZ(Math.PI/2);return g})();
  const beamMats=[0,1,2].map(()=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(1,.9,.6)},uA:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 uCol;uniform float uA;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
      void main(){float t=1.-vUv.y;float f=pow(clamp(abs(dot(normalize(vN+vec3(1e-5)),normalize(vV))),0.,1.),1.4);float s=clamp(1.-t,0.,1.);float a=pow(s,1.25)*smoothstep(0.,.06,clamp(t,0.,1.))*f*uA;gl_FragColor=vec4(uCol*a,1.);}`}));
  const beams=beamMats.map(m=>{const b=new THREE.Mesh(beamGeo,m);b.frustumCulled=false;b.visible=false;scene.add(b);return b});
  const ringGeo=new THREE.RingGeometry(.955,1,72);
  const rings=[];for(let i=0;i<22;i++){const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);rings.push(m)}
  const lineGeo=new THREE.BoxGeometry(1,.05,.07);
  const lines=[];for(let i=0;i<6;i++){const m=new THREE.Mesh(lineGeo,new THREE.MeshBasicMaterial({color:0xffe6aa,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));m.visible=false;scene.add(m);lines.push(m)}
  const discTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const m=c.getContext('2d'),g=m.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.6,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');m.fillStyle=g;m.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
  const discs=[];for(let i=0;i<30;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:discTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    m.rotation.x=-Math.PI/2;m.position.y=.04;m.visible=false;scene.add(m);discs.push(m)}
  const telMat=()=>new THREE.ShaderMaterial({uniforms:{uA:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uA;varying vec2 vUv;void main(){float e=smoothstep(0.,.12,vUv.y)*smoothstep(1.,.88,vUv.y);gl_FragColor=vec4(vec3(1.,.25,.3)*(1.-vUv.x)*uA*(.4+e),1.);}`});
  const tels=[0,1].map(()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),telMat());m.rotation.x=-Math.PI/2;m.position.y=.06;m.visible=false;m.frustumCulled=false;scene.add(m);return m});
  tels.forEach(m=>{m.geometry=m.geometry.clone();m.geometry.translate(.5,0,0)});

  /* ---------- Héroïne : esprit renard ---------- */
  const hero=new THREE.Group();
  const heroMat=new THREE.MeshBasicMaterial({color:new THREE.Color(1.0,.93,.8)});
  const outline=new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,.8,.3),side:THREE.BackSide});
  const body=new THREE.Mesh(new THREE.SphereGeometry(.34,20,16),heroMat);body.scale.set(1,1.05,1);hero.add(body);const ob=new THREE.Mesh(body.geometry,outline);ob.scale.set(1.13,1.17,1.13);hero.add(ob);
  for(const s of[-1,1]){const ear=new THREE.Mesh(new THREE.ConeGeometry(.13,.34,4),heroMat);ear.position.set(-.07,.34,s*.2);ear.rotation.x=s*.35;ear.rotation.z=.1;hero.add(ear);const oe=new THREE.Mesh(ear.geometry,outline);oe.position.copy(ear.position);oe.rotation.copy(ear.rotation);oe.scale.setScalar(1.3);hero.add(oe);
    const inner=new THREE.Mesh(new THREE.ConeGeometry(.07,.2,4),new THREE.MeshBasicMaterial({color:0xff9d8a}));inner.position.set(-.04,.33,s*.2);inner.rotation.x=s*.35;hero.add(inner);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.05,8,8),new THREE.MeshBasicMaterial({color:0x2a1a2c}));eye.position.set(.3,.06,s*.13);hero.add(eye)}
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xff8a7a}));nose.position.set(.35,-.02,0);hero.add(nose);
  const lantern=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),new THREE.MeshBasicMaterial({color:new THREE.Color(1.8,1.4,.8)}));scene.add(lantern);
  const tailMat=new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,.9,.4),transparent:true,opacity:.8});
  const tailM=[];for(let i=0;i<9;i++){const m=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),tailMat);scene.add(m);tailM.push(m)}
  hero.scale.setScalar(1.45);scene.add(hero);

  /* ---------- Ombres ---------- */
  const icoGeo=new THREE.IcosahedronGeometry(1,3),coneGeo=new THREE.ConeGeometry(1,1,5),torGeo=new THREE.TorusGeometry(1,.06,6,28),eyeGeo=new THREE.SphereGeometry(1,10,8);
  function enemyMat(){
    const m=new THREE.MeshLambertMaterial({color:0x1a0e30,emissive:0x000000});
    m.userData={rim:{value:.6},rimCol:{value:new THREE.Color(.5,.22,.95)}};
    m.onBeforeCompile=sh=>{sh.uniforms.uT=T;sh.uniforms.uRim=m.userData.rim;sh.uniforms.uRimCol=m.userData.rimCol;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>',`vec3 transformed=vec3(position);float ph=modelMatrix[3][0]*.7+modelMatrix[3][2]*.9;
          float w=sin(uT*3.+position.y*4.+ph)*.075+sin(uT*5.3+position.x*5.+ph)*.05;transformed+=normal*w;`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uRim;uniform vec3 uRimCol;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rim=pow(clamp(1.-dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),4.2);totalEmissiveRadiance+=uRimCol*rim*uRim;')};
    return m}
  const EN=new Map();
  function makeEnemy(e){
    const r=e.r/U*1.35,mat=enemyMat(),g=new THREE.Group(),sc=e.type==='tireur'?[.85,1.25,.85]:e.type==='spectre'?[.78,1.4,.78]:e.type==='sapeur'?[1.12,.85,1.12]:e.type==='pulsar'?[1.05,.95,1.05]:[1,.9,1];
    const b=new THREE.Mesh(icoGeo,mat);b.scale.set(r*sc[0],r*sc[1],r*sc[2]);b.castShadow=true;g.add(b);
    const spike=(n,len,wid,ringR,ang0=0,up=.5)=>{for(let i=0;i<n;i++){const a=ang0+i*TAU/n,c=new THREE.Mesh(coneGeo,mat);
      c.scale.set(wid,len,wid);c.position.set(-Math.cos(a)*ringR*.5,up*r*.9+len*.35,Math.sin(a)*ringR);c.rotation.z=Math.cos(a)*.35;c.rotation.x=-Math.sin(a)*.35;c.castShadow=true;g.add(c)}};
    if(e.type==='rodeur'||e.type==='mini')spike(2,r*.9,r*.28,r*.5,Math.PI/2,.35);
    if(e.type==='fendu')spike(3,r*.6,r*.25,r*.55,.4,.4);
    if(e.type==='brute'){spike(2,r*1.1,r*.3,r*.62,Math.PI/2,.5);spike(4,r*.55,r*.22,r*.95,.3,-.1)}
    if(e.type==='boss'){spike(9,r*.75,r*.14,r*.7,0,.75);spike(5,r*.5,r*.12,r*1.05,.3,-.2)}
    if(e.type==='sapeur'){const c=new THREE.Mesh(coneGeo,mat);c.scale.set(r*.18,r*.7,r*.18);c.position.set(0,r*1.25,0);g.add(c);
      const fu=new THREE.Mesh(eyeGeo,new THREE.MeshBasicMaterial({color:0xffa030}));fu.scale.setScalar(r*.2);fu.position.set(0,r*1.62,0);fu.name='fuse';g.add(fu)}
    if(e.type==='spectre'){mat.transparent=true;mat.opacity=.92;spike(3,r*.7,r*.2,r*.5,.5,.2)}
    if(e.type==='pulsar'){for(const k of[1.55,2.0]){const t=new THREE.Mesh(torGeo,new THREE.MeshBasicMaterial({color:0xff6ad0,transparent:true,opacity:.5}));t.scale.setScalar(r*k);t.rotation.x=Math.PI/2;t.name='ring';g.add(t)}}
    if(e.elite){const t=new THREE.Mesh(torGeo,new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,1.7,.5),transparent:true,opacity:.9}));t.scale.setScalar(r*1.5);t.rotation.x=Math.PI/2;t.position.y=r*.1;t.name='elite';g.add(t)}
    if(e.type==='tireur'){const t=new THREE.Mesh(torGeo,new THREE.MeshBasicMaterial({color:0x9a6aff,transparent:true,opacity:.55}));t.scale.setScalar(r*1.6);t.rotation.x=Math.PI/2;t.name='ring';g.add(t)}
    const n=e.type==='tireur'||e.type==='pulsar'?1:e.type==='boss'?3:2,eyes=[];
    for(let i=0;i<n;i++){const m=new THREE.Mesh(eyeGeo,new THREE.MeshBasicMaterial({color:0xffffff}));
      const off=n===1?0:(i-(n-1)/2)*r*(n===3?.55:.55);m.position.set(r*.62,r*.66,off);const sz=eyeSize(e)*1.4;m.scale.set(sz*.6,sz*.75,sz);g.add(m);eyes.push(m)}
    g.userData={mat,eyes,r};scene.add(g);return g}
  function eyeSize(e){return(e.type==='boss'?.17:e.type==='brute'?.13:e.type==='pulsar'?.15:e.type==='tireur'?.11:.09)}

  const blastRings=[0,1,2].map(()=>{const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:new THREE.Color(2.2,.9,.3),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m});
  const shield=new THREE.Mesh(new THREE.SphereGeometry(.62,24,16),new THREE.MeshBasicMaterial({color:new THREE.Color(.5,1.4,1.9),transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));shield.visible=false;scene.add(shield);

  /* ---------- Post-traitement ---------- */
  const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4});
  const comp=new EffectComposer(R,rt);
  comp.addPass(new RenderPass(scene,cam));
  // purge : un pixel NaN/Inf (bug GPU) se propagerait par le bloom et noircirait l'écran
  comp.addPass(new ShaderPass({uniforms:{tDiffuse:{value:null}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b))c=vec4(0.);gl_FragColor=vec4(clamp(c.rgb,0.,40.),1.);}`}));
  const bloom=new UnrealBloomPass(new THREE.Vector2(512,288),.6,.7,.9);comp.addPass(bloom);
  const tilt=new ShaderPass({uniforms:{tDiffuse:{value:null},uRes:{value:new THREE.Vector2(1280,720)},uAmt:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 uRes;uniform float uAmt;varying vec2 vUv;
      void main(){float d=abs(vUv.y-.47);float b=smoothstep(.2,.52,d)*uAmt;vec2 px=b*vec2(1.)*2./uRes;vec4 c=texture2D(tDiffuse,vUv)*.2;
        for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 o=vec2(cos(a),sin(a));c+=texture2D(tDiffuse,vUv+o*px*3.)*.1;}if(!(c.r==c.r)||!(c.g==c.g)||!(c.b==c.b))c=vec4(0.);gl_FragColor=c;}`});
  comp.addPass(tilt);comp.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},uTime:{value:0},uHurt:{value:0},uDim:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,uHurt,uDim;varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 c=vUv-.5;float r=dot(c,c);vec3 col;
        col.r=texture2D(tDiffuse,vUv+c*r*.012).r;col.g=texture2D(tDiffuse,vUv).g;col.b=texture2D(tDiffuse,vUv-c*r*.012).b;
        float l=dot(col,vec3(.299,.587,.114));
        col=mix(col*vec3(.9,.96,1.1),col*vec3(1.07,1.0,.9),smoothstep(.2,.75,l));
        col=mix(vec3(l),col,1.14-uDim*.7);
        float v=1.-smoothstep(.25,.95,length(c)*1.3);col*=mix(.5,1.,v);
        col+=(hash(vUv*vec2(1280.,720.)+fract(uTime))-.5)*.05;
        col=mix(col,col*vec3(1.5,.35,.4),uHurt*smoothstep(.1,.55,length(c)));
        gl_FragColor=vec4(clamp(col,0.,4.),1.);}`});
  comp.addPass(grade);

  /* ---------- API ---------- */
  const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.45),hit=new THREE.Vector3(),ndc=new THREE.Vector2();
  let t0=0;
  function resize(w,h,pr){
    R.setPixelRatio(pr);R.setSize(w,h,false);comp.setPixelRatio(pr);comp.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();
    gMat.uniforms.uPx.value=h*pr/(2*Math.tan(cam.fov*Math.PI/360));tilt.uniforms.uRes.value.set(w*pr,h*pr)}
  function updateMouse(){
    ndc.set(C.mouse.nx,C.mouse.ny);ray.setFromCamera(ndc,cam);
    if(ray.ray.intersectPlane(plane,hit)){C.mouse.x=hit.x*U+640;C.mouse.y=hit.z*U+365}}

  const tmpM=new THREE.Matrix4(),tmpQ=new THREE.Quaternion(),tmpV=new THREE.Vector3(),tmpS=new THREE.Vector3(),tmpE=new THREE.Euler();
  function rayDist(x,y,a,maxd){ // distance jusqu'au premier obstacle (pour borner le faisceau visible)
    const dx=Math.cos(a),dy=Math.sin(a);let best=maxd;
    for(const s of SEGS){const sx=s.x2-s.x1,sy=s.y2-s.y1,den=dx*sy-dy*sx;if(den>-1e-9&&den<1e-9)continue;
      const t=((s.x1-x)*sy-(s.y1-y)*sx)/den,u=((s.x1-x)*dy-(s.y1-y)*dx)/den;if(t>0&&u>=0&&u<=1&&t<best)best=t}
    return best}

  function render(){
    const ST=C.ST,E=C.E,SH=C.SH,PK=C.PK,PT=C.PT,ZN=C.ZN,RG=C.RG,FL=C.FL,time=S.t;gn=0;T.value=time;
    const dim=S.dim,dead=P.dead&&S.deadT>1.2;

    // caméra : légère dérive vers l'héroïne + secousses
    const fx=X(P.x)*.1,fz=Z(P.y)*.14;
    const sh=S.shake*.012;
    cam.position.set(camBase.x+fx+(Math.random()-.5)*sh,camBase.y+(Math.random()-.5)*sh,camBase.z+fz*.6+(Math.random()-.5)*sh);
    cam.lookAt(camLook.x+fx,0,camLook.z+fz);cam.updateMatrixWorld();

    // héroïne
    const px=X(P.x),pz=Z(P.y),bob=Math.sin(P.flick*4)*.07;
    hero.visible=!(P.dead&&S.deadT>.5)&&!(P.inv>0&&((P.flick*18)|0)%2&&!P.dashT);
    hero.position.set(px,.78+bob+(P.dashT>0?.05:0),pz);hero.rotation.y=-P.aim;hero.rotation.z=Math.sin(P.flick*4)*.04;
    const lx=px+Math.cos(P.aim)*.85,lz=pz+Math.sin(P.aim)*.85;lantern.position.set(lx,.95+bob,lz);lantern.scale.setScalar(1.3);lantern.visible=hero.visible;
    P.tail.forEach((t,i)=>{const m=tailM[i];if(!m)return;const k=1-i/P.tail.length;m.position.set(X(t.x),.4+bob*.5+Math.sin(time*5+i)*.04,Z(t.y));m.scale.setScalar(.07+k*.28);m.visible=hero.visible});
    glow(px,.9,pz,1.0,[1.2,.8,.4],.25*(hero.visible?1:0));
    if(hero.visible)glow(lx,.8+bob,lz,.9,[1.6,1.0,.5],.9);

    // halo et faisceaux
    const hf=.8+.2*(P.hp/ST.maxHp),flick=1+.035*Math.sin(P.flick*9)+.02*Math.sin(P.flick*23);
    const hr=ST.haloR*dim*hf*flick/U;
    halo.position.set(px,2.0,pz);halo.distance=hr*1.9+1;halo.intensity=dead?0:19*hf*flick*Math.max(.75,dim);
    const beam=P.firing&&!P.dead&&S.mode==='play',offs=ST.beams,br=ST.beamRange*dim;
    const cols=offs.length>1?[[1,.55,.75],[1,.9,.62],[.55,.85,1]]:[[1,.92,.66]];
    for(let i=0;i<3;i++){
      const s=spots[i],b=beams[i],m=beamMats[i];
      if(i<offs.length){const a=P.aim+offs[i],c=cols[i];s.position.set(px,1.45,pz);
        s.target.position.set(px+Math.cos(a)*6,.05,pz+Math.sin(a)*6);s.angle=Math.min(1.4,ST.beamAng*1.05);s.distance=br/U*1.12;
        s.color.setRGB(c[0],c[1],c[2]);
        const tgt=beam?(offs.length>1?52*ST.beamMul/.62:70):0;s.intensity=lerp(s.intensity,tgt,.35);
        const len=Math.max(.6,Math.min(br,rayDist(P.x,P.y,a,br))/U),w=Math.max(.05,Math.tan(Math.min(1.3,ST.beamAng))*len*1.05);
        b.visible=beam||m.uniforms.uA.value>.01;b.position.set(px,.95,pz);b.rotation.set(0,-a,0);b.scale.set(len,w,w);
        m.uniforms.uCol.value.setRGB(c[0],c[1],c[2]);m.uniforms.uA.value=lerp(m.uniforms.uA.value,beam?.34:0,.25)}
      else{s.intensity=0;b.visible=false}}

    // lanternes de pierre
    LANT.forEach((l,i)=>{
      const lit=l.lit>=1,k=lit?1:Math.min(1,l.charge)*.6,f=1+.07*Math.sin(time*11+l.seed)+.04*Math.sin(time*23+l.seed*3);
      lanLights[i].intensity=lit?22*f*(ST.lanR/178):(l.charge>.03?10*l.charge:0);lanLights[i].distance=ST.lanR/U*1.9*(lit?1:.6);
      lanMeshes[i].chMat.emissiveIntensity=lerp(lanMeshes[i].chMat.emissiveIntensity,lit?2.2*f:k*1.4,.2);
      if(lit)glow(X(l.x),1.1,Z(l.y),2.0*f,[1.6,1.0,.45],.8);
      if(!lit&&l.charge>.03)glow(X(l.x),1.1,Z(l.y),1.2*l.charge+.3,[1.4,.9,.5],.7*l.charge)});

    // flashs
    const fls=FL.slice(-4);
    flashLights.forEach((p,i)=>{const f=fls[i];if(!f){p.intensity=0;return}const t=f.t/f.m,Rr=f.grow?f.R*Math.min(1,t*1.6+.1):f.R;
      p.position.set(X(f.x),1.4,Z(f.y));p.intensity=(1-t)*f.pow*55;p.distance=Rr/U*1.6+1});

    // ombres
    const alive=new Set();
    for(const e of E){if(e.spawn>0&&e.spawn>.85)continue;alive.add(e);
      let g=EN.get(e);if(!g){g=makeEnemy(e);EN.set(e,g)}
      const k=e.spawn>0?clamp(1-e.spawn/.9,.01,1):1,r=g.userData.r,face=Math.atan2(P.y-e.y,P.x-e.x);
      const fade=e.st==='fade'?Math.max(.04,e.stT/.5):1;
      g.visible=true;g.position.set(X(e.x),r*.9+.12+Math.sin(e.t*2.4+e.seed)*.06+(e.type==='spectre'?.25:0),Z(e.y));g.rotation.y=-face;g.scale.setScalar((.3+.7*k)*fade*(e.elite==='blinde'?1.05:1));
      const m=g.userData.mat,u=m.userData;
      u.rim.value=(e.lit?1.3:.5)*(e.stun>0?.4:1)*(e.type==='boss'&&e.inv>0?2.2:1);
      u.rimCol.value.setRGB(e.burn>0?1:e.lit?1:e.elite?.95:.5,e.burn>0?.4:e.lit?.82:e.elite?.62:.22,e.burn>0?.1:e.lit?.55:e.elite?.15:.95);
      if(e.type==='spectre')m.opacity=e.st==='fade'?.25:.9;
      m.emissive.setRGB(e.flashT>0?.9:e.burn>0?.35+.15*Math.sin(time*20):0,e.flashT>0?.85:e.burn>0?.12:0,e.flashT>0?.8:0);
      g.children.forEach(o=>{if(o.name==='ring')o.rotation.z=time*1.4*(o.scale.x>2.5?-1:1);else if(o.name==='elite')o.rotation.z=-time*2});
      if(e.st==='fuse'){const fl=.5+.5*Math.sin(time*50);glow(X(e.x),r*.9+.2,Z(e.y),r*5,[2,.9,.2],.45+.45*fl);const fz=g.getObjectByName('fuse');if(fz)fz.material.color.setRGB(3,1.4+fl*2,.4)}
      const eb=hexRGB(e.eye),br_=(e.lit?1.9:1.15)*(e.stun>0?.4:1)*(e.type==='boss'&&e.inv>0?1.6:1)*e.ex;
      g.userData.eyes.forEach(m2=>{m2.material.color.setRGB(eb[0]*br_*2.4,eb[1]*br_*2.4,eb[2]*br_*2.4);m2.scale.y=eyeSize(e)*1.1*Math.max(.2,.65+.35*Math.sin(e.t*.9+e.seed))});
      g.userData.eyes.forEach(m2=>{const w=new THREE.Vector3();m2.getWorldPosition(w);glow(w.x,w.y+.05,w.z,eyeSize(e)*4.4*e.ex,eb,.6*br_)});
      if(e.spawn>0)glow(X(e.x),.4,Z(e.y),r*3,[.4,.15,.8],.5);
      glow(X(e.x),r*.9,Z(e.y),r*4.4,[.38,.16,.7],.11);
    }
    for(const[e,g]of EN)if(!alive.has(e)||e.dead){scene.remove(g);g.userData.mat.dispose();g.traverse(o=>{if(o.material&&o.material!==g.userData.mat)o.material.dispose()});EN.delete(e)}

    // télégraphes d'explosion des sapeurs
    let bi=0;for(const e of E){if(e.type==='sapeur'&&e.st==='fuse'&&bi<blastRings.length){const m=blastRings[bi++],t=1-e.stT/.75;m.visible=true;m.position.set(X(e.x),.1,Z(e.y));m.scale.setScalar(105/U);m.material.opacity=.25+.7*t*(.6+.4*Math.sin(time*40))}}
    for(;bi<blastRings.length;bi++)blastRings[bi].visible=false;
    // feux follets, voile, lucioles
    if(S.mode==='play'||S.mode==='pause')for(const w of S.wp){if(!w)continue;glow(X(w.x),.9,Z(w.y),1.0,[.6,1.5,1.8],.95);glow(X(w.x),.9,Z(w.y),.34,[2,2.2,2.2],1)}
    shield.visible=!!P.shield&&!P.dead&&S.mode==='play';if(shield.visible){shield.position.set(px,.85,pz);const sp=1+.05*Math.sin(time*6);shield.scale.setScalar(sp);glow(px,.9,pz,1.5,[.4,1.1,1.5],.35)}
    for(const f of flies){const x=f.x+Math.sin(time*f.sp+f.ph)*1.4,z=f.z+Math.cos(time*f.sp*.8+f.ph)*1.2,a=.35+.65*Math.max(0,Math.sin(time*1.6+f.ph*3));glow(x,f.y+Math.sin(time*f.sp*2+f.ph)*.25,z,.34,[.7,1.5,.7],a)}
    // télégraphes de charge
    let ti=0;for(const e of E){if((e.type==='brute'||e.type==='boss')&&e.st==='wind'&&ti<2){const t=1-e.stT/(e.type==='boss'?.9:.85),m=tels[ti++];
      m.visible=true;m.position.set(X(e.x),.06,Z(e.y));m.rotation.set(-Math.PI/2,0,e.aim);m.rotation.order='YXZ';m.rotation.set(-Math.PI/2,-e.aim,0);
      const len=(e.type==='boss'?820:560)/U;m.scale.set(len,e.r*.9/U,1);m.material.uniforms.uA.value=.2+.9*t}}
    for(;ti<2;ti++)tels[ti].visible=false;

    // orbes, butin, zones, particules
    for(const o of SH){const rgb=hexRGB(o.c);glow(X(o.x),.7,Z(o.y),1.1,rgb,.9);glow(X(o.x),.7,Z(o.y),.4,[2,2,2],1)}
    for(const k of PK){const f=1+.2*Math.sin(time*8+k.x);
      if(k.k==='e'){glow(X(k.x),.5,Z(k.y),.55*f,[1.4,.95,.4],.95);glow(X(k.x),.5,Z(k.y),.18,[2,1.8,1.2],1)}
      else{glow(X(k.x),.7,Z(k.y),1.1*f,[.5,1.4,.8],.9);glow(X(k.x),.7,Z(k.y),.3,[1.8,2,1.8],1)}}
    discs.forEach((d,i)=>{const z=ZN[i];if(!z){d.visible=false;return}const a=clamp(z.l/z.m*2,0,1),rgb=strRGB(z.c);
      d.visible=true;d.position.set(X(z.x),.04,Z(z.y));d.scale.setScalar(z.r/U*1.5);d.material.color.setRGB(rgb[0]*1.4,rgb[1]*1.4,rgb[2]*1.4);d.material.opacity=.55*a;
      if(i<ZN.length)glow(X(z.x),.35,Z(z.y),z.r/U*1.3,rgb,.5*a)});
    for(const q of PT){const a=clamp(q.l/q.m,0,1),rgb=hexRGB(q.c);glow(X(q.x),.55+(1-a)*.5,Z(q.y),Math.max(.06,q.s/U*2.6*(.4+.6*a)),[rgb[0]*1.6,rgb[1]*1.6,rgb[2]*1.6],a)}
    // anneaux et éclairs
    let ri=0,li=0;
    for(const r of RG){const t=r.t/r.m;
      if(r.line){const m=lines[li++];if(!m)continue;const dx=X(r.x2)-X(r.x),dz=Z(r.y2)-Z(r.y),len=Math.hypot(dx,dz);m.visible=true;
        m.position.set(X(r.x)+dx/2,.9,Z(r.y)+dz/2);m.rotation.set(0,-Math.atan2(dz,dx),0);m.scale.set(len,1,1+(1-t)*3);m.material.opacity=1-t;continue}
      const m=rings[ri++];if(!m)continue;const e=1-Math.pow(1-t,3),rgb=strRGB(r.c);
      m.visible=true;m.position.set(X(r.x),.1,Z(r.y));m.scale.setScalar(Math.max(.01,r.max*e/U));m.material.color.setRGB(rgb[0]*2,rgb[1]*2,rgb[2]*2);m.material.opacity=(1-t)*.95}
    for(;ri<rings.length;ri++)rings[ri].visible=false;for(;li<lines.length;li++)lines[li].visible=false;
    // poussière dans le faisceau
    // (générée côté jeu dans les particules)

    // décor animé
    for(let i=0;i<NPET;i++){const p=pet[i];p.y-=p.sp*.016;p.x+=(Math.sin(time*.7+p.ph)*.5+.7)*.014;p.z+=Math.cos(time*.5+p.ph)*.006;p.ph+=.012;
      if(p.y<0.05){p.y=7+Math.random()*2;p.x=(Math.random()-.5)*34;p.z=(Math.random()-.5)*20}if(p.x>17)p.x=-17;
      tmpE.set(time*.8+p.ph,p.ph,time*.6);tmpQ.setFromEuler(tmpE);tmpV.set(p.x,p.y,p.z);tmpS.setScalar(1);tmpM.compose(tmpV,tmpQ,tmpS);petals.setMatrixAt(i,tmpM)}
    petals.instanceMatrix.needsUpdate=true;
    mists.forEach((s,i)=>{s.position.x=((i*4.2+time*(.25+i*.04)+20)%40)-20;s.position.z=-6+((i*7)%13)+Math.sin(time*.2+i)*.8});

    gGeo.setDrawRange(0,gn);for(const a of['position','color','size','alpha'])gGeo.attributes[a].needsUpdate=true;
    grade.uniforms.uTime.value=time;grade.uniforms.uHurt.value=clamp(S.flash,0,.7);grade.uniforms.uDim.value=1-dim;
    bloom.strength=.6+(S.mode==='title'?.1:0);
    comp.render()}

  buildMap(C.MAP);
  return{resize,render,updateMouse,setMap:buildMap,pick:()=>({x:C.mouse.x,y:C.mouse.y}),scene,cam,R}
}
