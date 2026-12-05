// Moteur : corps MakeHuman (CC0) posé sur des positions d'articulations CMU, rendu croquis.
import * as THREE from './three.min.js';
export {THREE};

const V3=THREE.Vector3,Q=THREE.Quaternion,M4=THREE.Matrix4;
const v=(a)=>new V3(a[0],a[1],a[2]);

// ---------- Données ----------
export async function loadBody(base=''){
  const [meta,buf]=await Promise.all([fetch(base+'body.json').then(r=>r.json()),fetch(base+'body.txt').then(r=>r.text()).then(t=>{const b=Uint8Array.from(atob(t.trim()),c=>c.charCodeAt(0));return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()})]);
  const T={};for(const t of meta.targets)T[t.n]={i:new Uint16Array(buf,t.i,t.c),d:new Int16Array(buf,t.d,t.c*3)};
  return{meta,pos:new Float32Array(buf,meta.pos,meta.N*3),tri:new Uint16Array(buf,meta.tri,meta.ntri),T,
    si:new Uint8Array(buf,meta.si,meta.NB*4),sw:new Uint8Array(buf,meta.sw,meta.NB*4),bones:meta.bones,bi:Object.fromEntries(meta.bones.map((b,i)=>[b.n,i]))};
}

// ---------- Forme du corps ----------
// p = {g:0..1 (0 femme,1 homme), m:-1..1 musculature, w:-1..1 poids, age:0..1, race:[af,as,ca], face:{nom:poids}, ex:{nom:poids}}
export function shapePositions(B,p){
  const out=new Float32Array(B.pos),SC=1/B.meta.SC;
  const addT=(n,w)=>{if(!w)return;const t=B.T[n];if(!t)return;const{i,d}=t;for(let k=0;k<i.length;k++){const o=i[k]*3;out[o]+=d[k*3]*SC*w;out[o+1]+=d[k*3+1]*SC*w;out[o+2]+=d[k*3+2]*SC*w}};
  const bucket=x=>x>=0?[['average',1-x],['max',x]]:[['average',1+x],['min',-x]];
  for(const[g,gw]of[['female',1-p.g],['male',p.g]]){if(gw<=0)continue;
    ['african','asian','caucasian'].forEach((r,i)=>addT(`race-${g}-${r}`,gw*p.race[i]));
    for(const[mb,mw]of bucket(p.m))for(const[wb,ww]of bucket(p.w))addT(`univ-${g}-${mb}-${wb}`,gw*mw*ww);
    addT('old-'+g,gw*p.age);
  }
  for(const k in p.face||{})addT('f-'+k,p.face[k]);
  for(const k in p.ex||{})addT('ex-'+k,p.ex[k]);
  return out;
}
const mean=(P,list)=>{const r=new V3();for(const i of list)r.x+=P[i*3],r.y+=P[i*3+1],r.z+=P[i*3+2];return r.multiplyScalar(1/list.length)};

// ---------- Matériaux croquis ----------
export const STYLE={croquis:0,valeurs:1,modele:2,contour:3,silhouette:4};
export function makeMaterials(){
  const U={uL:{value:new V3(.5,.8,.4).normalize()},uStyle:{value:0},uPx:{value:1}};
  const vs=`#include <common>
#include <skinning_pars_vertex>
varying vec3 vN;varying vec3 vW;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
vN=normalize(mat3(modelMatrix)*objectNormal);vW=(modelMatrix*vec4(transformed,1.)).xyz;
}`;
  const fs=`uniform vec3 uL;uniform int uStyle;uniform float uPx;uniform vec3 uTint;uniform float uRim;varying vec3 vN;varying vec3 vW;
float hl(vec2 p,float a,float sp,float w){vec2 d=vec2(cos(a),sin(a));float t=dot(p,d)/sp;float dd=abs(fract(t)-.5)*sp;return 1.-smoothstep(w*.5-.5,w*.5+.6,dd);}
void main(){
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
 float k=clamp(dot(N,uL)*.5+.5,0.,1.);float dark=1.-k;float nv=abs(dot(N,normalize(cameraPosition-vW)));float rim=(1.-smoothstep(.12,.3,nv))*uRim;
 vec3 paper=vec3(.992,.988,.976)*uTint,ink=vec3(.2,.19,.24);
 if(uStyle==4){gl_FragColor=vec4(.15,.14,.19,1.);return;}
 if(uStyle==3){gl_FragColor=vec4(mix(paper,ink,rim*.85),1.);return;}
 if(uStyle==2){float s=smoothstep(0.,1.,dark);gl_FragColor=vec4(mix(mix(paper,vec3(.43,.41,.48),pow(s,1.15)*.95),ink,rim*.5),1.);return;}
 if(uStyle==1){vec3 c=dark>.62?vec3(.36,.35,.41):dark>.4?vec3(.68,.66,.72):paper;gl_FragColor=vec4(c,1.);return;}
 vec2 p=gl_FragCoord.xy/uPx;p+=vec2(sin(p.y*.045),cos(p.x*.05))*1.6;
 float l=0.;
 if(dark>.36)l=max(l,hl(p,.785,6.,mix(.8,1.6,smoothstep(.36,.7,dark))));
 if(dark>.56)l=max(l,hl(p,-.785,6.,mix(.8,1.5,smoothstep(.56,.85,dark))));
 if(dark>.74)l=max(l,hl(p,.2,4.5,1.2));
 vec3 base=mix(paper,vec3(.9,.89,.9),smoothstep(.2,.9,dark)*.6);
 gl_FragColor=vec4(mix(base,ink,max(l*.78,rim*.8)),1.);
}`;
  const skin=new THREE.ShaderMaterial({uniforms:{...U,uTint:{value:new V3(1,1,1)},uRim:{value:1}},vertexShader:vs,fragmentShader:fs});
  const ovs=`#include <common>
#include <skinning_pars_vertex>
uniform float uW;attribute float oW;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 mv=modelViewMatrix*vec4(transformed,1.);vec3 n=normalize(normalMatrix*objectNormal);
mv.xyz+=n*uW*oW*(-mv.z);gl_Position=projectionMatrix*mv;}`;
  const outline=new THREE.ShaderMaterial({uniforms:{uW:{value:.0022},uC:{value:new V3(.17,.16,.21)}},vertexShader:ovs,fragmentShader:`uniform vec3 uC;void main(){gl_FragColor=vec4(uC,1.);}`,side:THREE.BackSide,polygonOffset:true,polygonOffsetFactor:3,polygonOffsetUnits:6});
  const plain=skin.clone();plain.uniforms=skin.uniforms;  // objets (sans peau) : même rendu
  const outlineP=new THREE.ShaderMaterial({uniforms:outline.uniforms,vertexShader:ovs.replace('attribute float oW;','').replace('*oW*','*1.5*'),fragmentShader:outline.fragmentShader,side:THREE.BackSide,polygonOffset:true,polygonOffsetFactor:3,polygonOffsetUnits:6});
  return{skin,outline,outlineP,U};
}

// ---------- Figure ----------
export const EYE={r:.14,y:0,z:.01};
const BIG=['root','spine05','spine04','spine03','spine02','spine01','neck01','neck02','neck03','head'];
export class Figure{
  constructor(B,mats){this.B=B;this.mats=mats;this.group=new THREE.Group();this.shape=null}
  setShape(p){
    const B=this.B,P=shapePositions(B,p);this.P=P;this.p=p;
    if(this.mesh){this.group.remove(this.mesh,this.omesh);this.mesh.geometry.dispose()}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P.slice(0,B.meta.NB*3),3));g.setIndex(new THREE.BufferAttribute(B.tri,1));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(Uint16Array.from(B.si),4));const sw=Float32Array.from(B.sw,x=>x/255);for(let k=0;k<sw.length;k+=4){const t=sw[k]+sw[k+1]+sw[k+2]+sw[k+3]||1;sw[k]/=t;sw[k+1]/=t;sw[k+2]/=t;sw[k+3]/=t}g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
    g.computeVertexNormals();
    // contour plus fin sur le visage (évite les taches dans les creux)
    const FB=new Set(B.bones.map((b,i)=>/^(jaw|special|oris|levator|orbicularis|risorius|oculi|temporalis|tongue|eye)/.test(b.n)?i:-1));
    const oW=new Float32Array(B.meta.NB);for(let k=0;k<B.meta.NB;k++){let f=0;for(let j=0;j<4;j++)if(FB.has(B.si[k*4+j]))f+=B.sw[k*4+j]/255;oW[k]=1-Math.min(1,f*2.2)}
    g.setAttribute('oW',new THREE.BufferAttribute(oW,1));
    // os au repos, orientation identité
    const H=B.bones.map(b=>mean(P,b.h)),Tl=B.bones.map(b=>mean(P,b.t));this.H=H;this.Tl=Tl;
    const bones=B.bones.map((b,i)=>{const o=new THREE.Bone();o.name=b.n;return o});
    B.bones.forEach((b,i)=>{if(b.p>=0){bones[b.p].add(bones[i]);bones[i].position.copy(H[i]).sub(H[b.p])}else bones[i].position.copy(H[i])});
    this.bones=bones;this.skel=new THREE.Skeleton(bones);
    const m=new THREE.SkinnedMesh(g,this.mats.skin);m.add(bones[0]);m.updateMatrixWorld(true);m.bind(this.skel);m.frustumCulled=false;m.castShadow=true;
    const om=new THREE.SkinnedMesh(g,this.mats.outline);om.bind(this.skel,m.bindMatrix);om.frustumCulled=false;
    this.mesh=m;this.omesh=om;this.group.add(m,om);
    // yeux
    for(const s of['L','R']){const i=B.bi['eye.'+s],e=new THREE.Mesh(new THREE.SphereGeometry(EYE.r,24,16),this.mats.skin);e.position.set(0,EYE.y,EYE.z);const ir=new THREE.Mesh(new THREE.CircleGeometry(EYE.r*.36,20),new THREE.MeshBasicMaterial({color:0x8d8a96}));ir.position.set(0,0,EYE.r*.99);e.add(ir);const pu=new THREE.Mesh(new THREE.CircleGeometry(EYE.r*.15,14),new THREE.MeshBasicMaterial({color:0x26232c}));pu.position.set(0,0,EYE.r*.995);e.add(pu);bones[i].add(e)}
    // mesures
    const idx=n=>B.bi[n];this.leg=H[idx('lowerleg01.L')].distanceTo(H[idx('upperleg01.L')])+H[idx('foot.L')].distanceTo(H[idx('lowerleg01.L')]);
    this.s=this.leg/3.7;
    let top=0,chin=1e9;for(let k=0;k<B.meta.NB;k++){top=Math.max(top,P[k*3+1])}
    this.height=top;const jaw=Tl[idx('jaw')];this.headLen=top-jaw.y+.15;
    this.rest=this.restVectors();this.curl=null;
  }
  restVectors(){
    const H=this.H,b=n=>H[this.B.bi[n]],R={};
    for(const s of['L','R']){
      const sh=b('upperarm01.'+s),el=b('lowerarm01.'+s),wr=b('wrist.'+s),up=el.clone().sub(sh),fo=wr.clone().sub(el);
      const kn=['finger2-1','finger3-1','finger4-1','finger5-1'].map(f=>b(f+'.'+s)),kc=kn.reduce((a,x)=>a.add(x),new V3()).multiplyScalar(.25),hd=kc.clone().sub(wr),i2p=kn[3].clone().sub(kn[0]);
      const dors=new V3().crossVectors(hd,i2p).multiplyScalar(s==='L'?1:-1);
      const th=b('upperleg01.'+s),kneeP=b('lowerleg01.'+s),an=b('foot.'+s),thigh=kneeP.clone().sub(th),shin=an.clone().sub(kneeP);
      const toes=[1,2,3,4,5].map(t=>b(`toe${t}-1.`+s)).reduce((a,x)=>a.add(x),new V3()).multiplyScalar(.2);
      R[s]={up,fo,armH:new V3().crossVectors(up,fo).normalize(),hd,dors,thigh,shin,legH:new V3().crossVectors(thigh,new V3(0,0,-1)).normalize(),foot:toes.clone().sub(an),clav:sh.clone().sub(b('clavicle.'+s))};
    }
    return R;
  }
  // J : 30 points CMU (repère app : avant -z, gauche -x, sol y=0)
  pose(J,opt={}){
    const s=this.s,c=i=>new V3(-J[i][0]*s,J[i][1]*s,-J[i][2]*s),B=this.B,bi=B.bi,bones=this.bones,R0=this.rest;
    const frame=(d,sv)=>{const x=d.clone().normalize(),y=sv.clone().sub(x.clone().multiplyScalar(sv.dot(x)));if(y.lengthSq()<1e-10)y.set(0,1,0).sub(x.clone().multiplyScalar(x.y));y.normalize();const z=new V3().crossVectors(x,y);return new Q().setFromRotationMatrix(new M4().makeBasis(x,y,z))};
    const rot=(d0,s0,d1,s1)=>frame(d1,s1).multiply(frame(d0,s0).invert());
    const W={};// rotations monde
    const left=c(1).sub(c(6)),upP=c(11).sub(c(0));W.root=rot(new V3(1,0,0),new V3(0,1,0),left,upP);
    const chest=rot(new V3(1,0,0),new V3(0,1,0),c(16).sub(c(21)),c(13).sub(c(11)));
    const headQ=rot(new V3(0,1,0),new V3(0,0,1),c(15).sub(c(14)),c(26).sub(c(14)));
    [['spine05',.1],['spine04',.3],['spine03',.55],['spine02',.8],['spine01',1]].forEach(([n,t])=>W[n]=W.root.clone().slerp(chest,t));
    [['neck01',.3],['neck02',.55],['neck03',.8],['head',1]].forEach(([n,t])=>W[n]=chest.clone().slerp(headQ,t));
    const sides={L:{sh:16,el:17,wr:18,fi:19,th:28,hip:1,kn:2,an:3,toe:4},R:{sh:21,el:22,wr:23,fi:24,th:29,hip:6,kn:7,an:8,toe:9}};
    for(const S of['L','R']){const k=sides[S],r=R0[S];
      // clavicule : légère visée vers l'épaule cible
      const c0=r.clav.clone().applyQuaternion(chest).normalize(),c1=c(k.sh).sub(c(13)).normalize();let ang=Math.min(c0.angleTo(c1),.5);const ax=new V3().crossVectors(c0,c1);
      const aim=ax.lengthSq()>1e-8?new Q().setFromAxisAngle(ax.normalize(),ang*.6):new Q();W['clavicle.'+S]=aim.clone().multiply(chest);W['shoulder01.'+S]=W['clavicle.'+S];
      const up1=c(k.el).sub(c(k.sh)),fo1=c(k.wr).sub(c(k.el)),hb=new V3().crossVectors(up1,fo1),sinb=hb.length()/(up1.length()*fo1.length()+1e-9),fb=r.armH.clone().applyQuaternion(chest);
      let h=hb.normalize();const wgt=hb.dot(fb)<0?0:Math.min(1,Math.max(0,(sinb-.12)/.25));h=fb.clone().multiplyScalar(1-wgt).add(h.multiplyScalar(wgt));
      W['upperarm01.'+S]=rot(r.up,r.armH,up1,h);W['upperarm02.'+S]=W['upperarm01.'+S];
      const foQ=rot(r.fo,r.armH,fo1,h);W['lowerarm01.'+S]=foQ;
      const hd1=c(k.fi).sub(c(k.wr)),dors1=c(k.th).sub(c(k.wr));
      const handQ=rot(r.hd,r.dors,hd1,dors1);W['wrist.'+S]=handQ;
      W['lowerarm02.'+S]=foQ.clone().slerp(rot(r.fo,r.dors,fo1,dors1),.5);
      const th1=c(k.kn).sub(c(k.hip)),sh1=c(k.an).sub(c(k.kn)),lb=new V3().crossVectors(th1,sh1),lsin=lb.length()/(th1.length()*sh1.length()+1e-9),lf=r.legH.clone().applyQuaternion(W.root);
      let lh=lb.normalize();const lw=lb.dot(lf)<0?0:Math.min(1,Math.max(0,(lsin-.1)/.25));lh=lf.clone().multiplyScalar(1-lw).add(lh.multiplyScalar(lw));
      W['pelvis.'+S]=W.root;W['upperleg01.'+S]=rot(r.thigh,r.legH,th1,lh);W['upperleg02.'+S]=W['upperleg01.'+S];
      W['lowerleg01.'+S]=rot(r.shin,r.legH,sh1,lh);W['lowerleg02.'+S]=W['lowerleg01.'+S];
      W['foot.'+S]=rot(r.foot,r.legH,c(k.toe).sub(c(k.an)),lh);
    }
    // applique : local = inverse(parent monde) * monde ; os non pilotés = identité (suivent le parent)
    const world=new Array(bones.length);
    this.B.bones.forEach((b,i)=>{const pw=b.p>=0?world[b.p]:new Q();let w=W[b.n];
      if(!w){w=pw.clone();const cu=this.curlFor(b.n);if(cu)w.multiply(cu)}
      world[i]=w;bones[i].quaternion.copy(pw.clone().invert().multiply(w))});
    // position racine : centre des hanches sur la cible
    const hc=this.H[bi['upperleg01.L']].clone().add(this.H[bi['upperleg01.R']]).multiplyScalar(.5),r0=this.H[bi.root];
    const rootPos=c(0).sub(hc.clone().sub(r0).applyQuaternion(W.root));bones[0].position.copy(rootPos);
    this.mesh.updateMatrixWorld(true);
    // recalage au sol : contact pied
    const wp=n=>new V3().setFromMatrixPosition(bones[bi[n]].matrixWorld);
    const rest=n=>this.H[bi[n]].y;
    const posed=Math.min(...['L','R'].flatMap(S=>[wp('foot.'+S).y-rest('foot.'+S),wp('toe3-1.'+S).y-rest('toe3-1.'+S)]));
    const tgt=Math.min(J[3][1]-.17,J[4][1]-.05,J[8][1]-.17,J[9][1]-.05)*s;
    bones[0].position.y+=tgt-posed;this.mesh.updateMatrixWorld(true);
  }
  curlFor(n){const m=/^finger(\d)-(\d)\.(L|R)$/.exec(n);if(!m)return null;const S=m[3],r=this.rest[S],i=this.B.bi[n];
    const d=this.Tl[i].clone().sub(this.H[i]),ax=new V3().crossVectors(r.dors,d).normalize();const f=+m[1],seg=+m[2];
    const base=(this.curl&&this.curl[S])??.35;const a=(f===1?.15:[0,.35,.55,.4][seg])*base*2.2;return new Q().setFromAxisAngle(ax,a)}
  bonePos(n){return new V3().setFromMatrixPosition(this.bones[this.B.bi[n]].matrixWorld)}
  // 30 points CMU-like reconstruits depuis le corps posé (pour les calques de construction)
  joints30(){const p=n=>this.bonePos(n),L=(a,b,t)=>a.clone().lerp(b,t);
    const r=[];const hipC=p('upperleg01.L').add(p('upperleg01.R')).multiplyScalar(.5);
    r[0]=hipC;for(const[S,o]of[['L',1],['R',6]]){r[o]=p('upperleg01.'+S);r[o+1]=p('lowerleg01.'+S);r[o+2]=p('foot.'+S);r[o+3]=p('toe3-1.'+S);r[o+4]=p('toe3-2.'+S)}
    r[11]=p('spine03');r[12]=p('spine01');r[13]=p('neck01');r[14]=p('head');
    const hb=this.bones[this.B.bi.head];r[15]=new V3(0,this.Tl[this.B.bi.head].y-this.H[this.B.bi.head].y,0).applyMatrix4(hb.matrixWorld);
    for(const[S,o]of[['L',16],['R',21]]){r[o]=p('upperarm01.'+S);r[o+1]=p('lowerarm01.'+S);r[o+2]=p('wrist.'+S);r[o+3]=p('finger3-1.'+S);r[o+4]=p('finger1-2.'+S)}
    return r}
}
