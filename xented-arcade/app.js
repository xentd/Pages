"use strict";
/* =====================================================================
   XENTED Arcade — provably fair, play-credit originals. No backend.
   ===================================================================== */
const KEY='xented_arcade_v2';
const enc=new TextEncoder();
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
const rndHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const fmt=n=>n.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
let S;
try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}
if(!S||typeof S.bal!=='number')S={bal:1000,client:rndHex(8),server:rndHex(32),nonce:0,old:[],hist:[],wins:0,bets:0,wag:0,best:0,series:[1000],snd:true};
S.series=S.series||[S.bal];S.snd=S.snd!==false;S.best=S.best||0;

let shownBal=null;
function paintBal(){
  const el=$('#balTxt');if(!el)return;const to=S.bal;
  if(shownBal===null){shownBal=to;el.textContent=fmt(to);return}
  const from=shownBal,t0=performance.now();shownBal=to;cancelAnimationFrame(paintBal.r);
  const step=n=>{const k=Math.min(1,(n-t0)/450),e=1-Math.pow(1-k,3);el.textContent=fmt(from+(to-from)*e);if(k<1)paintBal.r=requestAnimationFrame(step)};
  paintBal.r=requestAnimationFrame(step);
}
const RANKS=[['Initiate',0],['Phantom',500],['Wraith',2500],['Reaper',10000],['Sovereign',50000]];
function paintRank(){
  let i=0;for(let k=0;k<RANKS.length;k++)if(S.wag>=RANKS[k][1])i=k;
  const next=RANKS[i+1],cur=RANKS[i][1],pct=next?clamp((S.wag-cur)/(next[1]-cur)*100,0,100):100;
  $('#rank').innerHTML=`<div class="rt"><div>${RANKS[i][0].toUpperCase()}</div><span>RANK ${i+1}</span></div><div class="bar"><i style="width:${pct}%"></i></div><small>${next?`${fmt(next[1]-S.wag)} credits wagered to ${next[0]}`:'Maximum rank reached'}</small>`;
}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}paintBal();paintRank()};

/* ---------------- Provably fair core ---------------- */
async function sha256Hex(s){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))))}
async function hmac(key,msg){
  const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(msg)));
}
/* HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:${round}`) → 8 floats in [0,1) per round (4 bytes each) */
async function floats(server,client,nonce,count){
  const out=[];
  for(let r=0;out.length<count;r++){
    const b=await hmac(server,`${client}:${nonce}:${r}`);
    for(let i=0;i<8&&out.length<count;i++){let f=0;for(let j=0;j<4;j++)f+=b[i*4+j]/Math.pow(256,j+1);out.push(f)}
  }
  return out;
}
const EDGE=0.99;
const ROWS=12;
const nCr=(n,k)=>{let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;return r};
const PL_RAW={low:[16,5,2,1.4,1.1,.9,.6,.9,1.1,1.4,2,5,16],med:[110,26,7,3,1.5,1,.4,1,1.5,3,7,26,110],high:[420,50,10,3,.6,.2,.1,.2,.6,3,10,50,420]};
const PL={};
for(const k in PL_RAW){
  const raw=PL_RAW[k],ev=raw.reduce((a,m,i)=>a+m*nCr(ROWS,i)/4096,0),s=EDGE/ev;
  PL[k]=raw.map(m=>Math.max(.1,Math.floor(m*s*100)/100));
}
const plRTP=k=>PL[k].reduce((a,m,i)=>a+m*nCr(ROWS,i)/4096,0);
const calc={
  dice:f=>Math.floor(f[0]*10001)/100,
  limbo:f=>Math.max(1,Math.floor(EDGE/(1-f[0])*100)/100),
  crash:f=>Math.max(1,Math.floor(EDGE/(1-f[0])*100)/100),
  coin:f=>f[0]<0.5?'Heads':'Tails',
  plinko:f=>{const p=[];for(let i=0;i<ROWS;i++)p.push(f[i]<0.5?0:1);return p},
  mines:(f,count)=>{const a=[...Array(25).keys()];for(let i=24;i>0;i--){const j=Math.floor(f[24-i]*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a.slice(0,count).sort((x,y)=>x-y)}
};
const minesMult=(m,k)=>k===0?1:Math.floor(EDGE*nCr(25,k)/nCr(25-m,k)*10000)/10000;

/* ---------------- Sound ---------------- */
let AC;
function tone(f,d=.1,type='sine',v=.05,when=0,slide=0){
  if(!S.snd)return;
  try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const t=AC.currentTime+when,o=AC.createOscillator(),g=AC.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);
    g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d+.02)}catch(e){}
}
const sfx={
  bet:()=>tone(300,.09,'triangle',.05,0,520),
  win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,.2,'sine',.055,i*.07)),
  big:()=>[392,523,659,784,1047,1319].forEach((f,i)=>tone(f,.28,'triangle',.06,i*.08)),
  lose:()=>tone(230,.32,'sawtooth',.035,0,80),
  tick:()=>tone(1200,.025,'square',.015),
  gem:()=>{tone(740,.12,'sine',.05);tone(1110,.18,'sine',.045,.06)},
  boom:()=>{tone(120,.5,'sawtooth',.07,0,30);tone(60,.6,'square',.05,0,25)},
  peg:()=>tone(500+Math.random()*400,.04,'sine',.02)
};
function paintSnd(){$('#snd').innerHTML=S.snd?'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>':'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'}

/* ---------------- Confetti / FX ---------------- */
const fxc=$('#fx'),fxx=fxc.getContext('2d');let parts=[],fxRaf=0;
function fxSize(){fxc.width=innerWidth*Math.min(devicePixelRatio,2);fxc.height=innerHeight*Math.min(devicePixelRatio,2)}
fxSize();addEventListener('resize',fxSize);
function burst(x,y,n=60,cols=['#ff2d55','#ff6a86','#ffc46b','#fff','#9b5cff'],power=1){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const k=fxc.width/innerWidth;
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=(3+Math.random()*9)*power;
    parts.push({x:x*k,y:y*k,vx:Math.cos(a)*s*k,vy:(Math.sin(a)*s-4)*k,g:.28*k,r:(2+Math.random()*4)*k,c:cols[i%cols.length],l:1,rot:Math.random()*6,vr:(Math.random()-.5)*.4,sq:Math.random()<.5})}
  if(!fxRaf)fxRaf=requestAnimationFrame(fxLoop);
}
function fxLoop(){
  fxx.clearRect(0,0,fxc.width,fxc.height);
  parts=parts.filter(p=>p.l>0&&p.y<fxc.height+40);
  for(const p of parts){p.vy+=p.g;p.x+=p.vx;p.y+=p.vy;p.vx*=.99;p.l-=.011;p.rot+=p.vr;
    fxx.save();fxx.globalAlpha=Math.max(0,p.l);fxx.translate(p.x,p.y);fxx.rotate(p.rot);fxx.fillStyle=p.c;fxx.shadowColor=p.c;fxx.shadowBlur=8;
    p.sq?fxx.fillRect(-p.r,-p.r/2,p.r*2,p.r):(fxx.beginPath(),fxx.arc(0,0,p.r/1.4,0,7),fxx.fill());fxx.restore()}
  fxRaf=parts.length?requestAnimationFrame(fxLoop):0;
}
function celebrate(mult,el){
  const r=(el||$('.stage')||document.body).getBoundingClientRect();
  burst(r.left+r.width/2,r.top+r.height/2.4,mult>=5?150:mult>=2?80:36,undefined,mult>=5?1.3:1);
  mult>=5?sfx.big():sfx.win();
}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.append(t);setTimeout(()=>t.remove(),2300)}
function modal(html){
  const b=document.createElement('div');b.className='modal-back';
  b.innerHTML=`<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  b.addEventListener('click',e=>{if(e.target===b)b.remove()});document.body.append(b);
  const x=$('.x',b);if(x)x.onclick=()=>b.remove();return b;
}
const X='<button class="x" aria-label="Close">✕</button>';

/* ---------------- Art ---------------- */
const GAMES=[
  {id:'dice',name:'Dice',desc:'Roll over or under',h:345},
  {id:'limbo',name:'Limbo',desc:'Pick your multiplier',h:325},
  {id:'crash',name:'Crash',desc:'Cash out before it bursts',h:355},
  {id:'mines',name:'Mines',desc:'Find gems, dodge bombs',h:300},
  {id:'plinko',name:'Plinko',desc:'Drop it. Watch it fall.',h:335,isNew:true},
  {id:'coin',name:'Coin Flip',desc:'Heads or tails',h:20}
];
const GEM='<svg viewBox="0 0 64 64"><defs><linearGradient id="gm1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9dffd8"/><stop offset="1" stop-color="#14b57e"/></linearGradient></defs><path d="M32 6l24 15-24 37L8 21z" fill="url(#gm1)"/><path d="M8 21h48L32 58z" fill="#0e8f63" opacity=".55"/><path d="M32 6l-9 15h18z" fill="#fff" opacity=".35"/></svg>';
const BOMB='<svg viewBox="0 0 64 64"><defs><radialGradient id="bm1" cx=".35" cy=".3"><stop offset="0" stop-color="#ff9bb0"/><stop offset="1" stop-color="#a3102f"/></radialGradient></defs><circle cx="30" cy="38" r="19" fill="url(#bm1)"/><path d="M43 24l8-8M48 9v7h7" stroke="#ffc46b" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="23" cy="31" r="5" fill="#fff" opacity=".4"/></svg>';
function scene(g){
  const h=g.h,id=g.id,sp=[...Array(14)].map((_,i)=>{const x=(i*83+30)%300,y=(i*127+20)%330,r=.8+((i*7)%3)*.6;return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${.15+(i%4)*.12}"/>`}).join('');
  const bg=`<defs><radialGradient id="bg-${id}" cx=".5" cy=".36" r=".75"><stop offset="0" stop-color="hsl(${h} 95% 50%)"/><stop offset=".55" stop-color="hsl(${h} 80% 20%)"/><stop offset="1" stop-color="hsl(${h} 70% 5%)"/></radialGradient><filter id="gl-${id}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="300" height="410" fill="url(#bg-${id})"/><path d="M0 250 L150 200 L300 250" stroke="rgba(255,255,255,.06)" fill="none"/>${sp}`;
  let body='';
  if(id==='dice')body=`<g filter="url(#gl-${id})"><g transform="translate(112 200) rotate(-16)"><rect x="-52" y="-52" width="104" height="104" rx="24" fill="rgba(255,45,85,.35)" stroke="#ff6a86" stroke-width="2"/></g><g transform="translate(168 168) rotate(14)"><rect x="-56" y="-56" width="112" height="112" rx="26" fill="#fff"/><g fill="#a3102f"><circle cx="-26" cy="-26" r="8"/><circle cx="26" cy="-26" r="8"/><circle cx="0" cy="0" r="8"/><circle cx="-26" cy="26" r="8"/><circle cx="26" cy="26" r="8"/></g></g></g>`;
  else if(id==='limbo')body=`<g filter="url(#gl-${id})"><path d="M30 290C80 290 110 120 150 120S230 255 270 255" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9"/><circle cx="150" cy="120" r="14" fill="#fff"/></g><path d="M30 150H270" stroke="rgba(255,255,255,.4)" stroke-dasharray="5 7"/><text x="150" y="108" fill="#fff" text-anchor="middle" font-size="30" font-weight="700" style="font-family:var(--display)">2.00×</text>`;
  else if(id==='crash')body=`<g filter="url(#gl-${id})"><g fill="rgba(255,255,255,.25)"><rect x="46" y="230" width="22" height="50" rx="5"/><rect x="82" y="205" width="22" height="75" rx="5"/><rect x="118" y="170" width="22" height="110" rx="5"/><rect x="154" y="150" width="22" height="130" rx="5"/><rect x="190" y="110" width="22" height="170" rx="5"/></g><path d="M40 270L110 215 150 190 200 120 262 62" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M236 58h28v28" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>`;
  else if(id==='mines')body=`<g filter="url(#gl-${id})"><g transform="translate(126 170) scale(2.4)">${GEM.replace(/id="gm1"/g,'id="gmc"').replace('url(#gm1)','url(#gmc)').replace('<svg viewBox="0 0 64 64">','<g transform="translate(-32 -32)">').replace('</svg>','</g>')}</g><g transform="translate(205 255) scale(1.2)">${BOMB.replace(/id="bm1"/g,'id="bmc"').replace('url(#bm1)','url(#bmc)').replace('<svg viewBox="0 0 64 64">','<g transform="translate(-32 -32)">').replace('</svg>','</g>')}</g></g>`;
  else if(id==='plinko'){let pg='';for(let r=0;r<5;r++)for(let c=0;c<=r+1;c++)pg+=`<circle cx="${150+(c-(r+1)/2)*46}" cy="${150+r*34}" r="5.5" fill="#fff" opacity=".85"/>`;body=`<g filter="url(#gl-${id})">${pg}<circle cx="168" cy="108" r="14" fill="#ff2d55"/><circle cx="168" cy="108" r="6" fill="#fff" opacity=".6"/></g>`}
  else body=`<g filter="url(#gl-${id})"><ellipse cx="150" cy="180" rx="74" ry="74" fill="#ffc46b" stroke="#fff" stroke-opacity=".6" stroke-width="6"/><ellipse cx="150" cy="180" rx="56" ry="56" fill="none" stroke="#a8661b" stroke-width="3" opacity=".7"/><path d="M122 152l56 56M178 152l-56 56" stroke="#7a3f08" stroke-width="12" stroke-linecap="round"/></g>`;
  return `<svg class="scene" viewBox="0 0 300 410" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${bg}${body}</svg>`;
}

/* ---------------- 3D hero ---------------- */
function initHero(cv){
  const host=cv.parentElement;let raf=0,vis=true,alive=true,mx=0,my=0,tx=0,ty=0;
  const io=new IntersectionObserver(e=>{vis=e[0].isIntersecting});io.observe(host);
  const onMove=e=>{const r=host.getBoundingClientRect();tx=((e.clientX-r.left)/r.width-.5)*2;ty=((e.clientY-r.top)/r.height-.5)*2};
  addEventListener('pointermove',onMove);
  let renderer=null;
  if(window.THREE){try{renderer=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true})}catch(e){renderer=null}}
  const cleanupCommon=()=>{alive=false;cancelAnimationFrame(raf);io.disconnect();removeEventListener('pointermove',onMove)};
  if(!renderer){ /* 2D fallback */
    const c=cv.getContext('2d');let t=0;const pts=[...Array(70)].map(()=>({x:Math.random(),y:Math.random(),s:Math.random()*.0007+.0002,r:Math.random()*1.8+.4}));
    const draw=()=>{if(!alive)return;raf=requestAnimationFrame(draw);if(!vis)return;
      const w=cv.clientWidth,h=cv.clientHeight,k=Math.min(devicePixelRatio,2);if(cv.width!==w*k){cv.width=w*k;cv.height=h*k}
      c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h);t+=.01;mx+=(tx-mx)*.06;my+=(ty-my)*.06;
      for(const p of pts){p.y-=p.s;if(p.y<0)p.y=1;c.fillStyle='rgba(255,106,134,.6)';c.beginPath();c.arc(p.x*w,p.y*h,p.r,0,7);c.fill()}
      c.save();c.translate(w/2+mx*18,h/2+my*14);c.rotate(Math.sin(t)*.08);c.shadowColor='#ff2d55';c.shadowBlur=40;c.strokeStyle='#ff2d55';c.lineCap='round';c.lineWidth=Math.min(w,h)*.085;
      const s=Math.min(w,h)*.27;c.beginPath();c.moveTo(-s,-s);c.lineTo(s,s);c.moveTo(s,-s);c.lineTo(-s,s);c.stroke();c.restore()};
    draw();return cleanupCommon;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(40,1,.1,100);cam.position.set(0,0,7.2);
  const group=new THREE.Group();scene.add(group);
  const core=new THREE.Mesh(new THREE.IcosahedronGeometry(1.55,1),new THREE.MeshStandardMaterial({color:0x16060d,metalness:.85,roughness:.3,flatShading:true,emissive:0x4a0618,emissiveIntensity:.9}));group.add(core);
  const wire=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.6,1)),new THREE.LineBasicMaterial({color:0xff2d55,transparent:true,opacity:.95}));group.add(wire);
  const inner=new THREE.Mesh(new THREE.IcosahedronGeometry(.85,0),new THREE.MeshBasicMaterial({color:0xff6a86,wireframe:true,transparent:true,opacity:.75}));group.add(inner);
  const rings=[];for(let i=0;i<3;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(2.3+i*.55,.012+i*.004,8,200),new THREE.MeshBasicMaterial({color:i==1?0x9b5cff:0xff2d55,transparent:true,opacity:.55}));r.rotation.set(Math.random()*3,Math.random()*3,0);group.add(r);rings.push(r)}
  const N=700,pos=new Float32Array(N*3);for(let i=0;i<N;i++){const r=3+Math.random()*5,a=Math.random()*6.283,b=Math.acos(2*Math.random()-1);pos[i*3]=r*Math.sin(b)*Math.cos(a);pos[i*3+1]=r*Math.sin(b)*Math.sin(a);pos[i*3+2]=r*Math.cos(b)}
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const pts=new THREE.Points(pg,new THREE.PointsMaterial({color:0xff6a86,size:.04,transparent:true,opacity:.8}));scene.add(pts);
  scene.add(new THREE.AmbientLight(0x553344,.8));
  const l1=new THREE.PointLight(0xff2d55,4,24);l1.position.set(3,3,5);scene.add(l1);
  const l2=new THREE.PointLight(0x9b5cff,3,24);l2.position.set(-4,-2,4);scene.add(l2);
  const resize=()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();group.position.x=w<700?0:.35};
  resize();addEventListener('resize',resize);
  let t=0;
  const loop=()=>{if(!alive)return;raf=requestAnimationFrame(loop);if(!vis||document.hidden)return;t+=.01;
    mx+=(tx-mx)*.05;my+=(ty-my)*.05;
    group.rotation.y+=.0055;group.rotation.x=my*.35+Math.sin(t*.7)*.08;group.position.y=Math.sin(t)*.08;
    const sc=1+Math.sin(t*2)*.025;core.scale.setScalar(sc);inner.rotation.x-=.012;inner.rotation.y+=.016;
    rings.forEach((r,i)=>{r.rotation.z+=.003*(i+1)*(i%2?-1:1);r.rotation.x+=.0016});
    pts.rotation.y-=.0008;l1.position.x=3+mx*3;l1.position.y=3-my*3;
    renderer.render(scene,cam)};
  loop();
  return()=>{cleanupCommon();removeEventListener('resize',resize);renderer.dispose()};
}

/* ---------------- Bet engine ---------------- */
function record(game,bet,mult,payout,nonce,detail){
  S.bets++;S.wag=Math.round((S.wag+bet)*100)/100;if(payout>bet){S.wins++;S.best=Math.max(S.best,payout-bet)}
  S.series.push(S.bal);if(S.series.length>150)S.series.shift();
  S.hist.unshift({game,bet,mult,payout,nonce,detail,t:Date.now()});S.hist=S.hist.slice(0,40);save();renderHistory();
}
async function startBet(amount){
  if(!(amount>0)){toast('Enter a bet above 0');return null}
  if(amount>S.bal+1e-9){toast('Not enough credits — hit Refill');return null}
  S.bal=Math.round((S.bal-amount)*100)/100;const nonce=S.nonce++;save();sfx.bet();
  return{amount,nonce,server:S.server,client:S.client};
}
const pay=a=>{S.bal=Math.round((S.bal+a)*100)/100;save()};
const betField=()=>`<div class="field"><label>Bet amount <b>credits</b></label><div class="inp"><input id="amt" type="number" min="0" step="0.01" value="10" inputmode="decimal"><button data-m="0.5">½</button><button data-m="2">2×</button><button data-m="max">Max</button></div></div>`;
function wireBet(root){
  const inp=$('#amt',root);
  $$('[data-m]',root).forEach(b=>b.onclick=()=>{const m=b.dataset.m;let v=+inp.value||0;v=m==='max'?S.bal:Math.floor(v*m*100)/100;inp.value=Math.max(0,v).toFixed(2);inp.dispatchEvent(new Event('input'))});
  return()=>Math.round((+inp.value||0)*100)/100;
}
const statBox=(...a)=>`<div class="stats">${a.map(([l,id,v])=>`<div class="stat"><i>${l}</i><b id="${id}">${v}</b></div>`).join('')}</div>`;
const chipPush=(sel,txt,win)=>{const c=$(sel);if(!c)return;const s=document.createElement('span');s.textContent=txt;if(win)s.className='w';c.prepend(s);while(c.children.length>10)c.lastChild.remove()};
function animNum(el,to,dur,f,done){const t0=performance.now();const step=n=>{const k=clamp((n-t0)/dur,0,1),e=1-Math.pow(1-k,3);el.textContent=f(1+(to-1)*e);if(k<1)requestAnimationFrame(step);else done&&done()};requestAnimationFrame(step)}

/* ---------------- Games ---------------- */
const G={};

G.dice=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Direction</label><div class="seg" id="dir"><button class="on" data-d="over">Roll Over</button><button data-d="under">Roll Under</button></div></div>
    <button class="btn primary big" id="go">Roll Dice</button></div>
    <div class="stage"><div style="width:100%;display:grid;gap:26px;justify-items:center">
      <div class="big-num" id="res">50.00</div>
      <div class="dicetrack" style="width:100%;max-width:640px"><div class="track" id="trk"><div class="mk" id="mk">0</div><div class="tg-thumb" id="th"></div><input id="tg" type="range" min="2" max="98" step="0.01" value="50" aria-label="Target"><span class="tick" style="left:0">0</span><span class="tick" style="left:25%">25</span><span class="tick" style="left:50%">50</span><span class="tick" style="left:75%">75</span><span class="tick" style="left:100%">100</span></div></div>
      ${statBox(['Multiplier','m','2.0000×'],['Win chance','c','50.00%'],['Target','tv','50.00'])}
    </div></div>`;
  const amt=wireBet(root);let dir='over',busy=false;
  const chance=()=>{const t=+$('#tg').value;return dir==='over'?100-t:t};
  const mult=()=>Math.floor(99/chance()*10000)/10000;
  const upd=()=>{const t=+$('#tg').value;const trk=$('#trk');trk.style.setProperty('--t',t+'%');
    trk.style.setProperty('--zl',dir==='over'?'rgba(255,45,85,.9)':'rgba(46,230,160,.9)');trk.style.setProperty('--zr',dir==='over'?'rgba(46,230,160,.9)':'rgba(255,45,85,.9)');
    $('#th').style.left=t+'%';$('#m').textContent=mult().toFixed(4)+'×';$('#c').textContent=chance().toFixed(2)+'%';$('#tv').textContent=t.toFixed(2)};
  $$('#dir button').forEach(b=>b.onclick=()=>{$$('#dir button').forEach(x=>x.classList.remove('on'));b.classList.add('on');dir=b.dataset.d;upd()});
  $('#tg').oninput=upd;upd();
  $('#go').onclick=async()=>{
    if(busy)return;busy=true;const b=await startBet(amt());if(!b){busy=false;return}
    const f=await floats(b.server,b.client,b.nonce,1),r=calc.dice(f),t=+$('#tg').value;
    const won=dir==='over'?r>t:r<t,m=mult(),p=won?Math.floor(b.amount*m*100)/100:0;
    const mk=$('#mk');mk.classList.add('show');mk.textContent=r.toFixed(2);mk.style.left=r+'%';
    const el=$('#res');el.className='big-num';let n=0;const iv=setInterval(()=>{el.textContent=(Math.random()*100).toFixed(2);sfx.tick();if(++n>9){clearInterval(iv);
      el.textContent=r.toFixed(2);el.className='big-num '+(won?'win':'lose');
      pay(p);record('Dice',b.amount,won?m:0,p,b.nonce,`${dir} ${t.toFixed(2)} → ${r.toFixed(2)}`);won?celebrate(m,$('.stage')):sfx.lose();busy=false}},45);
  };
};

G.limbo=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Target multiplier</label><div class="inp"><input id="tg" type="number" min="1.01" max="1000" step="0.01" value="2.00"></div></div>
    <button class="btn primary big" id="go">Place Bet</button></div>
    <div class="stage"><div style="width:100%;display:grid;gap:24px;justify-items:center">
      <div class="chips" id="chips"></div><div class="big-num" id="res">1.00×</div>
      ${statBox(['Target','t','2.00×'],['Win chance','c','49.50%'],['Payout on win','p','0.00'])}
    </div></div>`;
  const amt=wireBet(root);let busy=false;
  const tgt=()=>clamp(+$('#tg').value||1.01,1.01,1000);
  const upd=()=>{$('#t').textContent=tgt().toFixed(2)+'×';$('#c').textContent=(99/tgt()).toFixed(2)+'%';$('#p').textContent=fmt(amt()*tgt())};
  $('#tg').oninput=upd;$('#amt').oninput=upd;upd();
  $('#go').onclick=async()=>{
    if(busy)return;busy=true;const b=await startBet(amt());if(!b){busy=false;return}
    const f=await floats(b.server,b.client,b.nonce,1),r=calc.limbo(f),t=tgt(),won=r>=t,p=won?Math.floor(b.amount*t*100)/100:0;
    const el=$('#res');el.className='big-num';
    animNum(el,r,Math.min(1400,500+Math.log10(r+1)*500),v=>v.toFixed(2)+'×',()=>{el.textContent=r.toFixed(2)+'×';el.className='big-num '+(won?'win':'lose');
      chipPush('#chips',r.toFixed(2)+'×',won);pay(p);record('Limbo',b.amount,won?t:0,p,b.nonce,`target ${t.toFixed(2)}× → ${r.toFixed(2)}×`);won?celebrate(t,$('.stage')):sfx.lose();busy=false});
  };
};

G.coin=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Pick a side</label><div class="seg" id="side"><button class="on" data-s="Heads">Heads</button><button data-s="Tails">Tails</button></div></div>
    <button class="btn primary big" id="go">Flip · pays 1.98×</button></div>
    <div class="stage"><div style="display:grid;gap:30px;justify-items:center"><div class="cwrap"><div class="coin3" id="coin">
      <div class="face"><svg viewBox="0 0 48 48"><path d="M13 13l22 22M35 13L13 35" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg></div>
      <div class="face b"><svg viewBox="0 0 48 48"><path d="M24 7l15 17-15 17L9 24z" fill="none" stroke="#5c2a05" stroke-width="5" stroke-linejoin="round"/></svg></div></div></div>
      <div class="chips" id="chips"></div><div class="big-num" style="font-size:40px" id="res">&nbsp;</div></div></div>`;
  const amt=wireBet(root);let side='Heads',busy=false,rot=0;
  $$('#side button').forEach(b=>b.onclick=()=>{$$('#side button').forEach(x=>x.classList.remove('on'));b.classList.add('on');side=b.dataset.s});
  $('#go').onclick=async()=>{
    if(busy)return;busy=true;const b=await startBet(amt());if(!b){busy=false;return}
    const f=await floats(b.server,b.client,b.nonce,1),r=calc.coin(f),won=r===side,p=won?Math.floor(b.amount*1.98*100)/100:0;
    $('#res').className='big-num';$('#res').innerHTML='&nbsp;';
    rot=Math.ceil(rot/360)*360+1800+(r==='Tails'?180:0);$('#coin').style.transform=`rotateY(${rot}deg)`;
    for(let i=0;i<8;i++)setTimeout(sfx.tick,i*130);
    setTimeout(()=>{const el=$('#res');el.textContent=r+(won?' — you win':' — you lose');el.className='big-num '+(won?'win':'lose');chipPush('#chips',r[0],won);
      pay(p);record('Coin Flip',b.amount,won?1.98:0,p,b.nonce,`${side} → ${r}`);won?celebrate(1.98,$('.stage')):sfx.lose();busy=false},1200);
  };
};

G.mines=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Mines <b id="mv">3</b></label><input id="mc" type="range" min="1" max="24" value="3" aria-label="Mines"></div>
    <button class="btn primary big" id="go">Place Bet</button><button class="btn big" id="cash" disabled>Cash out</button>
    ${statBox(['Gems','g','0'],['Multiplier','m','1.0000×'],['Cash-out','p','0.00'])}</div>
    <div class="stage"><div class="mines" id="grid"></div></div>`;
  const amt=wireBet(root);let round=null;const grid=$('#grid');
  const draw=()=>{grid.innerHTML='';for(let i=0;i<25;i++){const t=document.createElement('button');t.className='tile';t.disabled=true;t.dataset.i=i;t.setAttribute('aria-label','Tile '+(i+1));t.innerHTML='<span class="f front"></span><span class="f back"></span>';grid.append(t)}};
  draw();$('#mc').oninput=e=>{$('#mv').textContent=e.target.value;upd()};
  const upd=()=>{const k=round?round.safe.size:0,m=round?round.m:+$('#mc').value,mu=minesMult(m,k);$('#g').textContent=k;$('#m').textContent=mu.toFixed(4)+'×';$('#p').textContent=fmt(round?round.amount*mu:0)};
  const flip=(t,svg,bomb,dim)=>{$('.back',t).innerHTML=svg;if(bomb)t.classList.add('bomb');t.classList.add('rev');if(dim)t.classList.add('dim')};
  const end=bust=>{const rd=round;round=null;
    $$('.tile',grid).forEach(t=>{const i=+t.dataset.i;t.disabled=true;if(t.classList.contains('rev'))return;
      if(rd.mines.includes(i))flip(t,BOMB,true,!bust);else flip(t,GEM,false,true)});
    $('#go').disabled=false;$('#cash').disabled=true;$('#mc').disabled=false};
  $('#go').onclick=async()=>{if(round)return;const b=await startBet(amt());if(!b)return;
    const m=+$('#mc').value,f=await floats(b.server,b.client,b.nonce,24);
    round={...b,m,mines:calc.mines(f,m),safe:new Set()};draw();$$('.tile',grid).forEach(t=>t.disabled=false);
    $('#go').disabled=true;$('#cash').disabled=false;$('#mc').disabled=true;upd()};
  grid.onclick=e=>{const t=e.target.closest('.tile');if(!t||!round||t.disabled)return;const i=+t.dataset.i;
    if(round.mines.includes(i)){flip(t,BOMB,true);sfx.boom();const st=$('.stage');st.classList.add('shake','flash');setTimeout(()=>st.classList.remove('shake','flash'),650);
      const r=round;record('Mines',r.amount,0,0,r.nonce,`${r.m} mines, bust after ${r.safe.size} gems`);end(true);upd()}
    else{round.safe.add(i);flip(t,GEM,false);t.disabled=true;sfx.gem();const rc=t.getBoundingClientRect();burst(rc.left+rc.width/2,rc.top+rc.height/2,14,['#2ee6a0','#9dffd8','#fff'],.5);upd();
      if(round.safe.size===25-round.m)$('#cash').click()}};
  $('#cash').onclick=()=>{if(!round||round.safe.size===0){toast('Reveal at least one gem first');return}
    const r=round,mu=minesMult(r.m,r.safe.size),p=Math.floor(r.amount*mu*100)/100;
    pay(p);record('Mines',r.amount,mu,p,r.nonce,`${r.m} mines, cashed out at ${r.safe.size} gems`);end(false);celebrate(mu,$('.stage'))};
  upd();
};

G.crash=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Auto cash-out <b>optional</b></label><div class="inp"><input id="auto" type="number" min="1.01" step="0.01" placeholder="e.g. 2.00"></div></div>
    <button class="btn primary big" id="go">Place Bet</button><button class="btn big" id="cash" disabled>Cash out</button></div>
    <div class="stage" style="padding:14px"><div style="width:100%;display:grid;justify-items:center;gap:6px"><div class="chips" id="chips"></div><canvas class="cv" id="cv" width="960" height="540"></canvas><div class="big-num" style="font-size:64px" id="res">1.00×</div></div></div>`;
  const amt=wireBet(root);let run=null,raf=0;const cv=$('#cv'),cx=cv.getContext('2d');
  const stars=[...Array(60)].map((_,i)=>({x:(i*97%960),y:(i*53%540),r:.5+(i%3)*.5,a:.1+(i%5)*.06}));
  const base=k=>Math.exp(0.1*k);
  const paint=(m,state)=>{const W=960,H=540,pl=60,pb=44,pt=20,pr=24;cx.clearRect(0,0,W,H);
    stars.forEach(s=>{cx.fillStyle=`rgba(255,255,255,${s.a})`;cx.beginPath();cx.arc(s.x,s.y,s.r,0,7);cx.fill()});
    const maxY=Math.max(2,m*1.25),yp=v=>H-pb-(H-pb-pt)*((v-1)/(maxY-1));
    cx.font='600 15px Manrope,system-ui';cx.textAlign='right';cx.fillStyle='rgba(255,255,255,.4)';cx.strokeStyle='rgba(255,255,255,.07)';cx.lineWidth=1;
    const nice=[.5,1,2,5,10,20,50,100,200,500,1000],stp=nice.find(n=>(maxY-1)/n<=5)||1000,ticks=[];for(let v=1;v<=maxY;v+=stp)ticks.push(+v.toFixed(2));
    ticks.forEach(v=>{const y=yp(v);cx.beginPath();cx.moveTo(pl,y);cx.lineTo(W-pr,y);cx.stroke();cx.fillText(v+'×',pl-10,y+5)});
    const total=Math.log(m)/0.1,col=state==='bust'?'#ff6a86':state==='cash'?'#2ee6a0':'#ff2d55';
    const pt2=s=>{const k=total*s;return[pl+(W-pl-pr)*(s*.92),yp(base(k))]};
    cx.beginPath();for(let s=0;s<=1.0001;s+=1/80){const[x,y]=pt2(s);s===0?cx.moveTo(x,y):cx.lineTo(x,y)}
    const[ex,ey]=pt2(1);
    const g=cx.createLinearGradient(0,H,0,0);g.addColorStop(0,'rgba(255,45,85,0)');g.addColorStop(1,col+'55');
    cx.save();cx.strokeStyle=col;cx.lineWidth=6;cx.lineJoin='round';cx.shadowColor=col;cx.shadowBlur=24;cx.stroke();cx.restore();
    cx.lineTo(ex,H-pb);cx.lineTo(pl,H-pb);cx.closePath();cx.fillStyle=g;cx.fill();
    cx.save();cx.fillStyle='#fff';cx.shadowColor=col;cx.shadowBlur=30;cx.beginPath();cx.arc(ex,ey,state==='bust'?3:9,0,7);cx.fill();cx.restore();
    if(state==='bust'){burstAtCanvas(ex,ey)}};
  const burstAtCanvas=(x,y)=>{const r=cv.getBoundingClientRect();burst(r.left+x/960*r.width,r.top+y/540*r.height,40,['#ff2d55','#ff6a86','#ffc46b'],1)};
  paint(1.0001,'idle');
  const finish=(state,mult)=>{cancelAnimationFrame(raf);const r=run;run=null;$('#go').disabled=false;$('#cash').disabled=true;const el=$('#res');
    if(state==='cash'){const p=Math.floor(r.amount*mult*100)/100;pay(p);el.className='big-num win';el.textContent=mult.toFixed(2)+'×';
      record('Crash',r.amount,mult,p,r.nonce,`cashed ${mult.toFixed(2)}×, crashed at ${r.point.toFixed(2)}×`);chipPush('#chips',r.point.toFixed(2)+'×',true);celebrate(mult,$('.stage'));paint(mult,'cash')}
    else{el.className='big-num lose';el.textContent='Crashed '+r.point.toFixed(2)+'×';const st=$('.stage');st.classList.add('shake','flash');setTimeout(()=>st.classList.remove('shake','flash'),650);sfx.boom();
      record('Crash',r.amount,0,0,r.nonce,`crashed at ${r.point.toFixed(2)}×`);chipPush('#chips',r.point.toFixed(2)+'×',false);paint(Math.max(1.0001,r.point),'bust')}};
  $('#go').onclick=async()=>{if(run)return;const b=await startBet(amt());if(!b)return;
    const f=await floats(b.server,b.client,b.nonce,1),point=calc.crash(f);
    run={...b,point,t0:performance.now(),auto:+$('#auto').value||0,lastTick:0};
    $('#go').disabled=true;$('#cash').disabled=false;$('#res').className='big-num';
    const tick=now=>{if(!run)return;const k=(now-run.t0)/1000,m=Math.floor(base(k)*100)/100;
      if(run.point<=1||m>=run.point){finish('bust');return}
      if(run.auto>=1.01&&m>=run.auto){finish('cash',run.auto);return}
      $('#res').textContent=m.toFixed(2)+'×';if(now-run.lastTick>180){run.lastTick=now;tone(300+m*60,.05,'sine',.012)}
      paint(m,'run');raf=requestAnimationFrame(tick)};
    raf=requestAnimationFrame(tick)};
  $('#cash').onclick=()=>{if(!run)return;const k=(performance.now()-run.t0)/1000,m=Math.floor(base(k)*100)/100;if(m>=run.point)finish('bust');else finish('cash',Math.max(1,m))};
  root._cleanup=()=>cancelAnimationFrame(raf);
};

G.plinko=root=>{
  root.innerHTML=`<div class="glass panel">${betField()}
    <div class="field"><label>Risk</label><div class="seg" id="risk"><button data-r="low">Low</button><button class="on" data-r="med">Medium</button><button data-r="high">High</button></div></div>
    <button class="btn primary big" id="go">Drop Ball</button>
    ${statBox(['Max win','mx','—'],['RTP','rtp','—'],['Balls','nb','0'])}</div>
    <div class="stage" style="padding:12px"><div style="width:100%;display:grid;justify-items:center;gap:8px"><div class="chips" id="chips"></div><canvas class="cv" id="pc" width="720" height="640" style="max-width:600px;aspect-ratio:720/640"></canvas></div></div>`;
  const amt=wireBet(root);let risk='med',balls=[],raf=0,flash={};
  const cv=$('#pc'),cx=cv.getContext('2d'),W=720,H=640,dx=46,rowY=i=>86+i*36,cxm=W/2,slotY=rowY(ROWS-1)+38;
  const slotX=k=>cxm+(k-ROWS/2)*dx;
  const heat=m=>m>=10?['#ff2d55','#a3102f']:m>=3?['#ff6a86','#b01a3a']:m>=1?['#ffc46b','#a8661b']:['#6a4a78','#2b1735'];
  const upd=()=>{const t=PL[risk];$('#mx').textContent=Math.max(...t)+'×';$('#rtp').textContent=(plRTP(risk)*100).toFixed(2)+'%';$('#nb').textContent=balls.length};
  const draw=()=>{cx.clearRect(0,0,W,H);
    for(let i=0;i<ROWS;i++)for(let j=0;j<i+3;j++){const x=cxm+(j-(i+2)/2)*dx,y=rowY(i);
      cx.fillStyle='rgba(255,255,255,.88)';cx.shadowColor='#ff6a86';cx.shadowBlur=10;cx.beginPath();cx.arc(x,y,5,0,7);cx.fill()}
    cx.shadowBlur=0;
    PL[risk].forEach((m,k)=>{const x=slotX(k),[a,b]=heat(m),fl=flash[k]||0;const g=cx.createLinearGradient(0,slotY,0,slotY+44);g.addColorStop(0,a);g.addColorStop(1,b);
      cx.save();cx.translate(0,fl*6);cx.fillStyle=g;cx.shadowColor=a;cx.shadowBlur=fl?30:6;cx.beginPath();cx.roundRect?cx.roundRect(x-dx/2+3,slotY,dx-6,44,9):cx.rect(x-dx/2+3,slotY,dx-6,44);cx.fill();cx.restore();
      cx.fillStyle='#fff';cx.font='700 12px "Chakra Petch",system-ui';cx.textAlign='center';cx.fillText(m>=100?Math.round(m)+'':m>=10?m.toFixed(0):m.toFixed(1),x,slotY+27);if(fl)flash[k]=Math.max(0,fl-.04)});
    const now=performance.now();
    for(const b of balls){const el=now-b.t0,seg=130,i=Math.floor(el/seg);let x,y;
      if(i>=ROWS){x=slotX(b.k);y=slotY-6;if(!b.done){b.done=true;land(b)}}
      else{const k=(el%seg)/seg,off0=(2*b.rp[i]-i)/2,off1=(2*b.rp[i+1]-(i+1))/2;
        const x0=cxm+off0*dx,x1=cxm+off1*dx,y0=i===0?rowY(0)-48:rowY(i-1),y1=rowY(i)-10;
        if(k<.55){const q=k/.55;x=x0;y=y0+(y1-y0)*q*q}else{const q=(k-.55)/.45;x=x0+(x1-x0)*q;y=y1+q*10-Math.sin(Math.PI*q)*7}
        if(b.lastI!==i){b.lastI=i;sfx.peg()}}
      b.trail.push([x,y]);if(b.trail.length>14)b.trail.shift();
      b.trail.forEach(([tx,ty],n)=>{cx.fillStyle=`rgba(255,45,85,${n/14*.35})`;cx.beginPath();cx.arc(tx,ty,9*n/14,0,7);cx.fill()});
      cx.save();cx.shadowColor='#ff2d55';cx.shadowBlur=22;const rg=cx.createRadialGradient(x-3,y-3,1,x,y,11);rg.addColorStop(0,'#fff');rg.addColorStop(.35,'#ff6a86');rg.addColorStop(1,'#ff2d55');cx.fillStyle=rg;cx.beginPath();cx.arc(x,y,10,0,7);cx.fill();cx.restore()}
    balls=balls.filter(b=>!b.gone);upd();
    raf=(balls.length||Object.values(flash).some(v=>v>0))?requestAnimationFrame(draw):0};
  const land=b=>{flash[b.k]=1;const m=PL[b.risk][b.k],p=Math.floor(b.bet*m*100)/100;pay(p);
    record('Plinko',b.bet,m>=1?m:m,p,b.nonce,`${b.risk} risk → slot ${b.k+1} (${m}×)`);
    chipPush('#chips',m+'×',m>=1);
    const r=cv.getBoundingClientRect();if(m>=1){burst(r.left+slotX(b.k)/W*r.width,r.top+slotY/H*r.height,m>=5?90:30,undefined,m>=5?1.2:.7);m>=5?sfx.big():sfx.win()}else sfx.lose();
    setTimeout(()=>{b.gone=true;if(!raf)raf=requestAnimationFrame(draw)},350)};
  $$('#risk button').forEach(bt=>bt.onclick=()=>{$$('#risk button').forEach(x=>x.classList.remove('on'));bt.classList.add('on');risk=bt.dataset.r;upd();draw()});
  $('#go').onclick=async()=>{if(balls.filter(b=>!b.done).length>=8){toast('Max 8 balls in flight');return}
    const b=await startBet(amt());if(!b)return;
    const f=await floats(b.server,b.client,b.nonce,ROWS),path=calc.plinko(f);
    const rp=[0];path.forEach(d=>rp.push(rp[rp.length-1]+d));
    balls.push({bet:b.amount,nonce:b.nonce,risk,rp,k:rp[ROWS],t0:performance.now(),trail:[],done:false});
    if(!raf)raf=requestAnimationFrame(draw)};
  root._cleanup=()=>cancelAnimationFrame(raf);
  upd();draw();
};

/* ---------------- History / fairness UI ---------------- */
function renderHistory(){
  const el=$('#hist');if(!el)return;
  if(!S.hist.length){el.innerHTML='<div class="empty">No bets yet. Your rounds will show up here.</div>';return}
  el.innerHTML=`<table><tr><th>Game</th><th>Bet</th><th>Mult</th><th>Payout</th><th>Nonce</th></tr>${S.hist.slice(0,10).map(h=>`<tr><td>${h.game}</td><td>${fmt(h.bet)}</td><td>${h.mult?h.mult.toFixed(2)+'×':'—'}</td><td class="${h.payout>h.bet?'p':'m'}">${h.payout>0?fmt(h.payout):'0.00'}</td><td>#${h.nonce}</td></tr>`).join('')}</table>`;
}
async function wireSeedBox(){
  const box=$('#seeds');if(!box)return;const h=await sha256Hex(S.server);
  box.innerHTML=`<h3>Fairness</h3><div class="field"><label>Server seed hash <b>committed</b></label><div class="mono">${h}</div></div>
   <div class="field" style="margin-top:12px"><label>Client seed</label><div class="inp"><input id="cs" value="${S.client}"><button id="csSave">Set</button></div></div>
   <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;flex-wrap:wrap"><span style="color:var(--muted);font-size:13px">Next nonce <b style="color:#fff">${S.nonce}</b></span><button class="btn" id="rot">Rotate &amp; reveal seed</button></div>`;
  $('#csSave').onclick=()=>{const v=$('#cs').value.trim();if(!v)return toast("Client seed can't be empty");S.client=v;S.nonce=0;save();toast('Client seed updated, nonce reset');wireSeedBox()};
  $('#rot').onclick=async()=>{const old={server:S.server,client:S.client};S.old.unshift(old);S.old=S.old.slice(0,10);S.server=rndHex(32);S.nonce=0;save();
    const m=modal(`<header><h3>Previous server seed revealed</h3>${X}</header><p style="color:var(--muted)">Open the verifier to recompute any bet you made with this seed. A new seed hash is now committed.</p><div class="mono">${old.server}</div><button class="btn primary" id="vv">Open verifier</button>`);
    $('#vv',m).onclick=()=>{m.remove();go('verify',old)};wireSeedBox()};
}

/* ---------------- Views ---------------- */
const view=$('#view');let cleanups=[];
function clean(){cleanups.forEach(f=>{try{f()}catch(e){}});cleanups=[]}
function go(where,pre){
  clean();$('#rail').classList.remove('open');$('#scrim').classList.remove('show');
  $$('.nav').forEach(n=>n.classList.toggle('on',n.dataset.go===where));scrollTo({top:0});
  if(where==='lobby')return lobby();if(where==='fair')return fairPage();if(where==='verify')return verifyPage(pre);
  const g=GAMES.find(x=>x.id===where);if(g)gamePage(g);
}
function spark(cv){
  const k=Math.min(devicePixelRatio,2),w=cv.clientWidth,h=cv.clientHeight;cv.width=w*k;cv.height=h*k;const c=cv.getContext('2d');c.setTransform(k,0,0,k,0,0);
  const d=S.series;if(d.length<2){c.fillStyle='rgba(255,255,255,.35)';c.font='600 14px Manrope,system-ui';c.textAlign='center';c.fillText('Place a few bets to see your balance curve',w/2,h/2);return}
  const mn=Math.min(...d),mx=Math.max(...d),pad=14,X=i=>pad+(w-pad*2)*i/(d.length-1),Y=v=>h-pad-(h-pad*2)*(mx===mn?.5:(v-mn)/(mx-mn));
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,45,85,.35)');g.addColorStop(1,'rgba(255,45,85,0)');
  c.beginPath();d.forEach((v,i)=>i?c.lineTo(X(i),Y(v)):c.moveTo(X(i),Y(v)));
  c.save();c.strokeStyle='#ff2d55';c.lineWidth=2.5;c.lineJoin='round';c.shadowColor='#ff2d55';c.shadowBlur=14;c.stroke();c.restore();
  c.lineTo(X(d.length-1),h);c.lineTo(X(0),h);c.closePath();c.fillStyle=g;c.fill();
  c.fillStyle='#fff';c.beginPath();c.arc(X(d.length-1),Y(d[d.length-1]),4,0,7);c.fill();
}
const I={
  gift:'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ff6a86" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-3 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-2 3-5 3"/></svg>',
  shield:'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ff6a86" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  crown:'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ff6a86" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18l2-11 5 5 2-7 2 7 5-5 2 11z"/></svg>'
};
function lobby(){
  const rate=S.bets?Math.round(S.wins/S.bets*100):0;
  view.innerHTML=`<div class="lobby">
   <section class="hero"><div class="copy"><div class="eyebrow">Provably fair originals</div>
     <h1>Play it <em>blood-red</em>.<br>Verify everything.</h1>
     <p>Six originals built on a committed seed, your own client seed and a nonce. Every outcome can be recomputed in your browser, and there is no way to change one after you bet.</p>
     <div class="row"><button class="btn primary" data-play="plinko">Play Plinko</button><button class="btn" data-go="verify">Verify a bet</button></div>
     <div class="facts"><div class="fact"><b>6</b><span>Originals</span></div><div class="fact"><b>1%</b><span>House edge</span></div><div class="fact"><b>${S.bets}</b><span>Your rounds</span></div></div></div>
     <div class="gl"><canvas class="h3d"></canvas></div></section>
   <section class="spot">
     <article class="glass promo"><div class="ico">${I.gift}</div><h3>Out of credits? Refill.</h3><p>Credits are free and unlimited. Top your balance back up to 1,000 any time.</p><button class="btn" id="pr1">Refill credits</button></article>
     <article class="glass promo"><div class="ico">${I.crown}</div><h3>Climb the ranks</h3><p>Wager credits to rise from Initiate to Sovereign. Ranks are cosmetic and live in your browser.</p><button class="btn" data-play="dice">Start climbing</button></article>
     <article class="glass promo"><div class="ico">${I.shield}</div><h3>Trust the maths</h3><p>HMAC-SHA256 outcomes, published edge, seed rotation and a built-in verifier.</p><button class="btn" data-go="fair">How it works</button></article>
   </section>
   <section><div class="sec-head"><div><h2>XENTED Originals</h2><p>Hover a card. Pick a game.</p></div><label class="search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="q" type="search" placeholder="Search games…" aria-label="Search games"></label></div>
   <div class="cards" id="cards"></div></section>
   <section><div class="sec-head"><div><h2>Your session</h2><p>Stored only in this browser.</p></div><button class="btn" id="pr3">Reset everything</button></div>
   <div class="session"><div class="glass"><h3>Balance curve</h3><canvas id="sp"></canvas></div>
   <div class="glass"><h3>Stats</h3><div class="kpis"><div class="kpi"><i>Bets</i><b>${S.bets}</b></div><div class="kpi"><i>Win rate</i><b>${rate}%</b></div><div class="kpi"><i>Wagered</i><b>${fmt(S.wag)}</b></div><div class="kpi"><i>Best win</i><b>${fmt(S.best)}</b></div></div></div></div></section>
   <section><div class="sec-head"><div><h2>How a round is decided</h2></div></div>
   <div class="steps"><div class="glass step"><h3>Commit</h3><p>You see the SHA-256 hash of the server seed before you bet, so it can't be swapped afterwards.</p></div><div class="glass step"><h3>Combine</h3><p>HMAC-SHA256 mixes the server seed with your client seed and an incrementing nonce.</p></div><div class="glass step"><h3>Verify</h3><p>Rotate your seed to reveal the old one, then replay any bet in the verifier.</p></div></div></section>
  </div>`;
  const draw=q=>{$('#cards').innerHTML=GAMES.filter(g=>g.name.toLowerCase().includes(q)).map(g=>`<button class="card" data-play="${g.id}"><div class="art">${scene(g)}<span class="pill">99% RTP</span>${g.isNew?'<span class="pill new">NEW</span>':''}<span class="play"><svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg></span></div><div class="meta"><b>${g.name}</b><span>${g.desc}</span></div></button>`).join('')||'<div class="empty">No games match.</div>'};
  draw('');$('#q').oninput=e=>draw(e.target.value.toLowerCase());
  $('#cards').addEventListener('pointermove',e=>{const c=e.target.closest('.card');if(!c)return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`rotateY(${x*12}deg) rotateX(${-y*12}deg) translateY(-6px)`});
  $('#cards').addEventListener('pointerout',e=>{const c=e.target.closest('.card');if(c)c.style.transform=''});
  $('#pr1').onclick=refill;
  $('#pr3').onclick=()=>{if(confirm('Reset balance, seeds and history?')){localStorage.removeItem(KEY);location.reload()}};
  spark($('#sp'));cleanups.push(initHero($('.h3d')));
}
function gamePage(g){
  view.innerHTML=`<div class="gamewrap"><div class="crumb"><button class="btn" data-go="lobby">← Lobby</button><b>${g.name}</b><span>${g.desc}</span></div>
   <div class="game" id="gm"></div>
   <div class="below"><div class="glass box"><h3>Recent bets</h3><div id="hist"></div></div><div class="glass box" id="seeds"></div></div></div>`;
  const root=$('#gm');G[g.id](root);cleanups.push(()=>root._cleanup&&root._cleanup());renderHistory();wireSeedBox();
}
function fairPage(){
  view.innerHTML=`<div class="gamewrap"><div class="crumb"><b>Provably Fair</b></div>
  <div class="glass box" style="display:grid;gap:12px;line-height:1.7">
   <p>Before you bet, the arcade commits to a <b>server seed</b> by showing its SHA-256 hash. You choose the <b>client seed</b>. Each bet uses an incrementing <b>nonce</b>.</p>
   <p>Outcomes come from <span class="mono">HMAC_SHA256(serverSeed, "clientSeed:nonce:round")</span>. Every 4 bytes become a number in [0,1), so a result can't be picked after seeing your bet.</p>
   <ul style="padding-left:20px;color:#d9c7d4;display:grid;gap:6px">
    <li><b>Dice</b> — roll = floor(f × 10001) / 100. Multiplier = 99 / win chance.</li>
    <li><b>Limbo / Crash</b> — result = max(1, floor(0.99 / (1 − f) × 100) / 100).</li>
    <li><b>Coin Flip</b> — Heads if f &lt; 0.5. Pays 1.98×.</li>
    <li><b>Mines</b> — Fisher–Yates shuffle of 25 tiles using 24 floats; the first N are mines. Payout = 0.99 × C(25,k) / C(25−N,k).</li>
    <li><b>Plinko</b> — 12 floats, one per row: f &lt; 0.5 goes left, otherwise right. Slot = number of rights. Slot multipliers are scaled so RTP stays near 99%; the exact RTP is shown on the game.</li>
   </ul>
   <p>All of this runs in your browser. There is no server, no wallet and no admin tool. <a href="#" data-go="verify">Open the verifier</a>.</p>
  </div><div class="glass box" id="seeds"></div></div>`;
  wireSeedBox();
}
function verifyPage(pre={}){
  view.innerHTML=`<div class="gamewrap"><div class="crumb"><b>Verify a Bet</b></div>
  <div class="glass box" style="display:grid;gap:14px;max-width:660px">
   <div class="field"><label>Game</label><select id="vg" class="inp" style="padding:12px;background:rgba(0,0,0,.4);width:100%;border:1px solid var(--line);border-radius:12px">${GAMES.map(g=>`<option value="${g.id}">${g.name}</option>`).join('')}</select></div>
   <div class="field"><label>Server seed <b>revealed</b></label><div class="inp"><input id="vs" value="${pre.server||''}"></div></div>
   <div class="field"><label>Client seed</label><div class="inp"><input id="vc" value="${pre.client||S.client}"></div></div>
   <div class="field"><label>Nonce</label><div class="inp"><input id="vn" type="number" min="0" value="0"></div></div>
   <div class="field" id="vm" hidden><label>Mines count</label><div class="inp"><input id="vmc" type="number" min="1" max="24" value="3"></div></div>
   <button class="btn primary" id="vgo">Verify</button><div id="vout"></div></div></div>`;
  $('#vg').onchange=()=>$('#vm').hidden=$('#vg').value!=='mines';
  $('#vgo').onclick=async()=>{const s=$('#vs').value.trim(),c=$('#vc').value.trim(),n=+$('#vn').value,g=$('#vg').value;
    if(!s||!c)return toast('Enter both seeds');const f=await floats(s,c,n,24),h=await sha256Hex(s);let r;
    if(g==='dice')r='Roll: '+calc.dice(f).toFixed(2);
    else if(g==='limbo'||g==='crash')r='Result: '+calc[g](f).toFixed(2)+'×';
    else if(g==='coin')r='Result: '+calc.coin(f);
    else if(g==='plinko'){const p=calc.plinko(f);r=`Path: ${p.map(x=>x?'R':'L').join('')} → slot ${p.reduce((a,b)=>a+b,0)+1} of ${ROWS+1}`}
    else{const m=calc.mines(f,+$('#vmc').value||3);r='Mine tiles (1–25): '+m.map(x=>x+1).join(', ')}
    $('#vout').innerHTML=`<div class="mono"><div style="font:700 20px var(--display);color:#fff">${r}</div><div style="margin-top:10px;color:var(--muted)">Server seed hash (should match what you saw before betting)</div>${h}</div>`};
}

/* ---------------- Wiring ---------------- */
function refill(){S.bal=Math.max(S.bal,1000);save();toast('Balance topped up to 1,000 credits')}
document.addEventListener('click',e=>{
  const p=e.target.closest('[data-play]');if(p){e.preventDefault();return go(p.dataset.play)}
  const n=e.target.closest('[data-go]');if(n){e.preventDefault();go(n.dataset.go)}
});
$('#gameNav').innerHTML=GAMES.map(g=>`<button class="nav" data-go="${g.id}"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="4" opacity=".9"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/></svg>${g.name}${g.isNew?'<span class="nt">NEW</span>':''}</button>`).join('');
$('#refill').onclick=refill;
$('#snd').onclick=()=>{S.snd=!S.snd;save();paintSnd();if(S.snd)sfx.win()};
$('#menuBtn').onclick=()=>{$('#rail').classList.add('open');$('#scrim').classList.add('show')};
$('#scrim').onclick=()=>{$('#rail').classList.remove('open');$('#scrim').classList.remove('show')};
paintSnd();save();lobby();
