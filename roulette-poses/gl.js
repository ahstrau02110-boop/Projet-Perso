// Rendu 3D réel (three.js) de la liste de primitives du mannequin : volumes, profondeur, hachures, contours.
import * as THREE from './three.min.js';
const V3=THREE.Vector3;

// ---------- petits outils vectoriels (tableaux [x,y,z]) ----------
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),nrm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]},ma=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
const lrp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const perp=d=>nrm(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0]));
const orth=(v,d)=>{const r=ma(v,d,-dot(v,d));return len(r)<1e-6?perp(d):nrm(r)};
const hex=c=>[parseInt(c.slice(1,3),16)/255,parseInt(c.slice(3,5),16)/255,parseInt(c.slice(5,7),16)/255];

// ---------- accumulateur de géométrie ----------
class Acc{constructor(){this.p=[];this.n=[];this.c=[];this.i=[]}
  // anneaux : liste de {c,u,v,a,b} ; ferme les bouts par des pôles
  rings(R,col,N=18,caps=[true,true]){const b0=this.p.length/3,rgb=hex(col);
    for(const r of R)for(let k=0;k<N;k++){const t=k/N*Math.PI*2,p=add(add(r.c,mul(r.u,r.a*Math.cos(t))),mul(r.v,r.b*Math.sin(t)));this.p.push(...p);this.n.push(0,0,0);this.c.push(...rgb)}
    for(let j=0;j<R.length-1;j++)for(let k=0;k<N;k++){const a=b0+j*N+k,b=b0+j*N+(k+1)%N,c=a+N,d=b+N;this.i.push(a,b,c,b,d,c)}
    const pole=(r,dir,ring,pt)=>{const id=this.p.length/3;this.p.push(...(Array.isArray(pt)?pt:r.c));this.n.push(0,0,0);this.c.push(...rgb);for(let k=0;k<N;k++){const a=b0+ring*N+k,b=b0+ring*N+(k+1)%N;dir?this.i.push(id,a,b):this.i.push(id,b,a)}};
    if(caps[0])pole(R[0],0,0,caps[0]);if(caps[1])pole(R[R.length-1],1,R.length-1,caps[1]);
    this.smooth(b0)}
  // normales lissées sur la dernière primitive
  smooth(b0){const P=this.p,Nn=this.n,I=this.i;for(let q=this.i0??0;q<I.length;q+=3){const a=I[q],b=I[q+1],c=I[q+2];if(a<b0)continue;
      const e1=[P[b*3]-P[a*3],P[b*3+1]-P[a*3+1],P[b*3+2]-P[a*3+2]],e2=[P[c*3]-P[a*3],P[c*3+1]-P[a*3+1],P[c*3+2]-P[a*3+2]],f=cross(e1,e2);
      for(const v of[a,b,c]){Nn[v*3]+=f[0];Nn[v*3+1]+=f[1];Nn[v*3+2]+=f[2]}}
    for(let v=b0;v<P.length/3;v++){const l=Math.hypot(Nn[v*3],Nn[v*3+1],Nn[v*3+2])||1;Nn[v*3]/=l;Nn[v*3+1]/=l;Nn[v*3+2]/=l}this.i0=I.length}
  // triangles plats (faces de boîtes, polygones)
  flat(pts,col,n){const b0=this.p.length/3,rgb=hex(col);if(!n){n=nrm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])))}
    for(const p of pts){this.p.push(...p);this.n.push(...n);this.c.push(...rgb)}for(let k=1;k<pts.length-1;k++)this.i.push(b0,b0+k,b0+k+1);this.i0=this.i.length}
  geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setIndex(this.i);return g}
}
// sphère
function sphere(A,c,r,col,N=18){const R=[];for(let j=1;j<N/2;j++){const th=j/(N/2)*Math.PI;R.push({c:ma(c,[0,1,0],-r*Math.cos(th)),u:[0,0,1],v:[1,0,0],a:r*Math.sin(th),b:r*Math.sin(th)})}
  A.rings(R,col,N,[ma(c,[0,1,0],-r),ma(c,[0,1,0],r)])}
// cylindre conique avec calottes sphériques
function capsule(A,a,b,ra,rb,col,N=16,caps=true){const d0=sub(b,a),L=len(d0);if(L<1e-5){sphere(A,a,Math.max(ra,rb),col);return}const d=mul(d0,1/L),u=perp(d),v=cross(d,u),R=[];
  const sl=Math.asin(Math.max(-.95,Math.min(.95,(ra-rb)/L)));
  if(caps)for(let j=0;j<=4;j++){const th=-Math.PI/2+(Math.PI/2+sl)*j/4;R.push({c:ma(a,d,ra*Math.sin(th)),u,v,a:ra*Math.cos(th),b:ra*Math.cos(th)})}
  else R.push({c:a,u,v,a:ra,b:ra});
  if(caps)for(let j=0;j<=4;j++){const th=sl+(Math.PI/2-sl)*j/4;R.push({c:ma(b,d,rb*Math.sin(th)),u,v,a:Math.max(1e-4,rb*Math.cos(th)),b:Math.max(1e-4,rb*Math.cos(th))})}
  else R.push({c:b,u,v,a:rb,b:rb});
  A.rings(R,col,N,[!caps,!caps])}
// tube le long d'une polyligne (rayons variables, transport parallèle)
function sweep(A,pts,rads,col,N=14,caps=[true,true]){if(pts.length<2)return;let u=null;const R=[];
  for(let i=0;i<pts.length;i++){const d=nrm(sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)]));u=u?orth(u,d):perp(d);R.push({c:pts[i],u,v:cross(d,u),a:rads[i],b:rads[i]})}
  const ext=(r,d,s)=>[1,2].map(k=>({c:ma(r.c,d,s*r.a*(k===1?.55:.9)),u:r.u,v:r.v,a:r.a*(k===1?.83:.42),b:r.b*(k===1?.83:.42)}));
  if(caps[0]){const d=nrm(sub(pts[0],pts[1]));R.unshift(...ext(R[0],d,1).reverse())}
  if(caps[1]){const n=pts.length,d=nrm(sub(pts[n-1],pts[n-2]));R.push(...ext(R[R.length-1],d,1))}
  A.rings(R,col,N,caps)}
// membre anatomique : section elliptique, profil musculaire, torsion
function limb(A,s,col,ink){const d0=sub(s.b,s.a),L=len(d0),d=mul(d0,1/L),R=[];
  const P=s.prof,at=t=>{let i=0;while(i<P.length-2&&P[i+1][0]<t)i++;const p=P[i],q=P[i+1],k=Math.max(0,Math.min(1,(t-p[0])/((q[0]-p[0])||1))),h=k*k*(3-2*k);return p.map((x,j)=>x+(q[j]-x)*h)};
  const M=24;for(let j=0;j<=M;j++){const t=j/M,[,w,dp,ov,ou]=at(t);const uo=orth(s.u1?lrp(s.u,s.u1,t):s.u,d);let u=uo,v=cross(d,u);if(dot(v,s.v)<0){u=mul(u,-1);v=mul(v,-1)}
    R.push({c:ma(ma(ma(s.a,d,t*L),v,(ov||0)*s.sc),uo,(ou||0)*s.sc),u,v,a:w*s.sc,b:dp*s.sc})}
  // calottes arrondies
  const f=R[0],l=R[R.length-1];const capA=[.6,.3].map(k=>({c:ma(f.c,d,-Math.min(f.a,f.b)*(1-k)*.9),u:f.u,v:f.v,a:f.a*k,b:f.b*k})),capB=[.6,.3].map(k=>({c:ma(l.c,d,Math.min(l.a,l.b)*(1-k)*.9),u:l.u,v:l.v,a:l.a*k,b:l.b*k}));
  A.rings([...capA.reverse(),...R,...capB],col,20);
  if(ink&&!s.nr)for(const j of[7,15]){const r=R[j],pts=[];for(let k=0;k<28;k++){const t=k/28*Math.PI*2;pts.push(add(add(r.c,mul(r.u,r.a*1.012*Math.cos(t))),mul(r.v,r.b*1.012*Math.sin(t))))}inkLine(ink,pts,PX*.32,'#8d8a97',true)}}
// trait d'encre (tube fin)
function inkLine(A,pts,w,col,closed){const P=closed?[...pts,pts[0]]:pts;for(let i=0;i<P.length-1;i++)capsule(A,P[i],P[i+1],w,w,col,6,true)}

// ---------- matériaux ----------
const VS=`varying vec3 vN;varying vec3 vW;varying vec3 vC;
void main(){vC=color;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const FS=`uniform vec3 uL;uniform int uStyle;uniform float uPx;uniform float uLit;varying vec3 vN;varying vec3 vW;varying vec3 vC;
${NOISE}
// trait de crayon : épaisseur variable par ligne, coupures, léger tremblé
float pencil(vec2 p,float a,float sp,float w,float seed){vec2 d=vec2(cos(a),sin(a)),t=vec2(-d.y,d.x);float u=dot(p,d)/sp,along=dot(p,t);float li=floor(u);
 float wob=(vn(vec2(along*.02,li*3.1+seed))-.5)*.5;float dd=abs(fract(u+wob*.3)-.5)*sp;float ww=w*(.55+.9*h21(vec2(li,seed)));
 float brk=smoothstep(.18,.32,vn(vec2(along*.035+seed,li*7.3)));return (1.-smoothstep(ww*.5-.4,ww*.5+.7,dd))*brk*(.6+.4*h21(vec2(li*1.7,seed+3.)));}
void main(){
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(cameraPosition-vW);
 float k=clamp(dot(N,uL)*.5+.5,0.,1.),dark=1.-k,nv=abs(dot(N,V)),rim=1.-smoothstep(.08,.26,nv);
 vec2 p=gl_FragCoord.xy/uPx;float grain=vn(p*.9)*.5+vn(p*.23)*.5;
 vec3 lead=vec3(.23,.23,.27),paper=vC;
 if(uStyle==2){gl_FragColor=vec4(vC.b>vC.r+.02&&vC.r>.85?vec3(.42,.4,.5):vec3(.15,.14,.19),1.);return;}
 if(uLit<.5){float m=smoothstep(.3,1.,dark)*.13+grain*.03;gl_FragColor=vec4(mix(paper*(1.-m),lead,rim*.35),1.);return;}
 float l=0.;
 if(dark>.48)l=max(l,pencil(p,.9,5.5,mix(.5,1.6,smoothstep(.48,.78,dark)),1.));
 if(dark>.64)l=max(l,pencil(p,-.55,5.,mix(.5,1.4,smoothstep(.64,.88,dark)),7.));
 if(dark>.82)l=max(l,pencil(p,.25,3.6,1.1,13.));
 float tone=smoothstep(.35,1.,dark)*(.1+grain*.12);
 vec3 base=paper*(1.-tone);
 gl_FragColor=vec4(mix(base,lead,max(l*.7,rim*.3)),1.);
}`;
const OVS=`uniform float uW;uniform float uSeed;uniform float uJit;
float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);float w=.45+1.1*n3(position*2.3+uSeed);mv.xyz+=n*uW*w*(-mv.z);vec4 cp=projectionMatrix*mv;
 cp.xy+=(vec2(n3(position*1.7+uSeed*2.),n3(position*1.7+uSeed*3.+5.))-.5)*uJit*cp.w;gl_Position=cp;}`;

let renderer,scene,camera,mats,canvas;
export function init(cv){canvas=cv;renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setClearColor(0x000000,0);renderer.autoClear=false;
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(30,1,.1,1000);
  const U={uL:{value:new V3(.5,.8,.4).normalize()},uStyle:{value:0},uPx:{value:1},uLit:{value:0}};
  mats={U,solid:new THREE.ShaderMaterial({uniforms:U,vertexShader:VS,fragmentShader:FS,vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}),
    ink:new THREE.ShaderMaterial({vertexShader:`varying vec3 vC;void main(){vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}`,vertexColors:true}),
    hull:new THREE.ShaderMaterial({uniforms:{uW:{value:.0032},uSeed:{value:0},uJit:{value:0}},vertexShader:OVS,fragmentShader:`void main(){gl_FragColor=vec4(.2,.2,.24,1.);}`,side:THREE.BackSide}),
    hull2:new THREE.ShaderMaterial({uniforms:{uW:{value:.002},uSeed:{value:4.3},uJit:{value:.004}},vertexShader:OVS,fragmentShader:`void main(){gl_FragColor=vec4(.45,.44,.5,.55);}`,side:THREE.BackSide,transparent:true,depthWrite:false})};
  return true}

// ---------- conversion de la scène ----------
const FILL={eye:'#fbfaf7',iris:'#9a95a6',brow:'#6b6676',lip:'#f3e6e6',lid:'#77727f',hair:'#efebf6',mus:'#f6c4b6',lm:'#7fa6f0',b:'#ffffff',j:'#f3a43b',inner:'#f9c7a0',dark:'#2b2b2b',prop:'#e8eef7',horn:'#f6ecd6',wing:'#ffffff',ball:'#ffe3c2',bone:'#2b2b2b',skin:'#ffffff'};
const INK='#34343c',PX=.0085; // PX : épaisseur d'1 px de trait en unités monde (vue d'ensemble)
function buildMeshes(S){
  const solid=new Acc(),hullA=new Acc(),ink=new Acc();
  const col=c=>FILL[c]||'#ffffff';
  for(const s of S){
    if(s.k==='t'){for(const A of[solid,hullA])capsule(A,s.a,s.b,s.ra,s.rb,col(s.c));
      if(s.ring){const d=nrm(sub(s.b,s.a)),u=perp(d),v=cross(d,u),m=lrp(s.a,s.b,.5),r=(s.ra+s.rb)/2*1.01,pts=[];for(let k=0;k<24;k++){const t=k/24*Math.PI*2;pts.push(add(m,add(mul(u,r*Math.cos(t)),mul(v,r*Math.sin(t)))))}inkLine(ink,pts,PX*.45,'#8d8a97',true)}}
    else if(s.k==='s'){const r=s.r*(s.cl==='j'?.7:1);for(const A of(s.nh?[solid]:[solid,hullA]))sphere(A,s.c,r,col(s.cl))}
    else if(s.k==='m'){limb(solid,s,col(s.c),ink);limb(hullA,s,col(s.c))}
    else if(s.k==='g'){const b0=solid.p.length/3,rgb=hex(col(s.c)),nv=s.P.length,nu=s.P[0].length,id=[];
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const p=s.P[j][i];id.push(p?solid.p.length/3:-1);if(p){solid.p.push(...p);solid.n.push(0,0,0);solid.c.push(...rgb)}}
      for(let j=0;j<nv-1;j++)for(let i=0;i<nu-1;i++){const a=id[j*nu+i],b=id[j*nu+i+1],c=id[(j+1)*nu+i],d=id[(j+1)*nu+i+1];if(a<0||b<0||c<0||d<0)continue;solid.i.push(a,b,c,b,d,c)}
      solid.smooth(b0)}
    else if(s.k==='r'){for(const A of[solid,hullA])sweep(A,s.pts,s.rads,col(s.c),14,[s.c0,s.c1])}
    else if(s.k==='f'){solid.flat(s.pts,col(s.c),s.n);inkLine(ink,s.pts,PX*.75,INK,true);
      if(s.mid){const m=(a,b)=>lrp(s.pts[a],s.pts[b],.5);inkLine(ink,[m(0,1),m(2,3)],PX*.35,'#6d6a78');inkLine(ink,[m(1,2),m(3,0)],PX*.35,'#6d6a78')}}
    else if(s.k==='p'){if(s.pts.length>2){solid.flat(s.pts,col(s.c));inkLine(ink,s.pts,PX*.7,INK,true)}}
    else if(s.k==='l'){inkLine(ink,[s.a,s.b],Math.max(PX*.5,s.w*PX*.5),s.c==='lm'?'#3b6fd6':s.c==='prop'?'#6b6680':INK)}
    else if(s.k==='d'){const off=p=>ma(p,s.n,.012);
      for(const t of s.strokes){const P=t.pts.map(off);
        if(t.dot){sphere(ink,P[0],Math.max(.012,t.dot),INK,8);continue}
        if(t.fill&&P.length>2){const c=P.reduce(add).map(x=>x/P.length);const b0=ink.p.length/3,rgb=hex(t.fill);ink.p.push(...ma(c,s.n,.002));ink.n.push(0,0,0);ink.c.push(...rgb);for(const p of P){ink.p.push(...ma(p,s.n,.002));ink.n.push(0,0,0);ink.c.push(...rgb)}for(let k=0;k<P.length;k++)ink.i.push(b0,b0+1+k,b0+1+(k+1)%P.length,b0,b0+1+(k+1)%P.length,b0+1+k)}
        if(t.w>0)inkLine(ink,P,Math.max(.003,t.w*.5),INK,t.close)}}
    else if(s.k==='rg'){const d=s.d,u=perp(d),v=cross(d,u),pts=[];for(let k=0;k<32;k++){const t=k/32*Math.PI*2;pts.push(add(s.c,add(mul(u,s.r*Math.cos(t)),mul(v,s.r*Math.sin(t)))))}inkLine(ink,pts,Math.max(PX*.4,(s.w||1)*PX*.5),INK,true)}
  }
  const g=new THREE.Group();
  const hg=hullA.geo(),ms=new THREE.Mesh(solid.geo(),mats.solid),mh=new THREE.Mesh(hg,mats.hull),mh2=new THREE.Mesh(hg,mats.hull2),mi=new THREE.Mesh(ink.geo(),mats.ink);mh2.renderOrder=-1;
  for(const m of[ms,mh,mh2,mi]){m.frustumCulled=false;g.add(m)}g.userData={ms,mh,mh2,mi};return g}

// P : scène (P.S) ; view : {center, Dc, K, inv, rect, H, close, dpr, lit, style, L}
export function begin(W,H,dpr){renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);renderer.setScissorTest(false);renderer.clear();mats.U.uPx.value=dpr}
export function draw(P,v){
  if(!P._g){P._g=buildMeshes(P.S)}cur.add(P);
  scene.clear();scene.add(P._g);
  const{rect,center,Dc,K}=v,o=v.cyo||0,fullH=rect.h+2*Math.abs(o),f=K*Dc;
  camera.fov=2*Math.atan(fullH/2/f)*180/Math.PI;camera.aspect=rect.w/fullH;
  camera.setViewOffset(rect.w,fullH,0,o<0?2*Math.abs(o):0,rect.w,rect.h);
  const pos=add(center,v.inv([0,0,Dc])),up=v.inv([0,1,0]);camera.position.set(...pos);camera.up.set(...up);camera.lookAt(...center);
  camera.near=v.close?Math.max(.05,Dc-v.rad*.95):Math.max(.05,Dc*.05);camera.far=Dc*4+50;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  mats.U.uL.value.set(...v.L);mats.U.uLit.value=v.lit?1:0;mats.U.uStyle.value=v.style==='sil'?2:0;
  mats.hull.uniforms.uW.value=(v.style==='sil'?.8:1.6)/(K*Dc);mats.hull2.uniforms.uW.value=2.4/(K*Dc);P._g.userData.mh2.visible=v.style!=='sil';
  const inkCol=v.style==='sil';P._g.userData.mi.visible=!inkCol;
  renderer.setViewport(rect.x,v.H-rect.y-rect.h,rect.w,rect.h);renderer.setScissor(rect.x,v.H-rect.y-rect.h,rect.w,rect.h);renderer.setScissorTest(true);
  renderer.clearDepth();renderer.render(scene,camera);
}
export function dispose(P){if(P&&P._g){P._g.traverse(o=>o.geometry&&o.geometry.dispose());P._g=null}}
// libère les géométries des scènes qui ne sont plus affichées
let prev=new Set(),cur=new Set();
const _draw=draw;
export function end(){for(const P of prev)if(!cur.has(P))dispose(P);prev=cur;cur=new Set()}
export function track(P){cur.add(P)}
