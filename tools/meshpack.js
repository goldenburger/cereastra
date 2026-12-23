const fs=require('fs'),zlib=require('zlib'),{unmesh,unverts,unvol}=require('./unpack.js');
const gz=b=>zlib.gzipSync(Buffer.from(b.buffer?b.buffer:b,b.byteOffset||0,b.byteLength),{level:9}).length;
function encMesh(v,f,nv){ const nf=f.length/3, N=nv, he=new Map(); 
  for(let t=0;t<nf;t++)for(let j=0;j<3;j++){ const k=f[t*3+j]*N+f[t*3+(j+1)%3]; const l=he.get(k); if(l)l.push(t); else he.set(k,[t]) }
  const used=new Uint8Array(nf), map=new Int32Array(nv).fill(-1), inv=[], sym=[], lit=[]; let wm=0,done=0,seed=0,ne=0;
  const org=[],nx=[],pv=[],live=[],at=new Int32Array(nv).fill(-1),st=[];
  const wr=n=>{ while(n>127){lit.push(n&127|128);n>>>=7} lit.push(n) }; const nw=o=>{map[o]=wm;inv.push(o);return wm++};
  const mk=o=>{org[ne]=o;live[ne]=1;at[o]=ne;st.push(ne);return ne++}; const cnt=[0,0,0,0,0,0,0];
  while(done<nf){
    if(!st.length){ while(used[seed])seed++; const t=seed; used[t]=1;done++;cnt[6]++; const v=[0,1,2].map(j=>{const o=f[t*3+j]; if(map[o]<0){wr(0);return nw(o)} wr(wm-map[o]);return map[o]}); const [x,y,z]=v;
      const c=mk(z),b=mk(y),a=mk(x); nx[a]=b;nx[b]=c;nx[c]=a;pv[b]=a;pv[c]=b;pv[a]=c; continue }
    const e=st.pop(); if(!live[e])continue; const n=nx[e],p=pv[e],x=org[e],y=org[n];
    const t=(he.get(inv[y]*N+inv[x])||[]).find(t=>!used[t]); if(t===undefined){sym.push(4);cnt[4]++;continue}
    used[t]=1;done++; let j=0; while(!(f[t*3+j]===inv[y]&&f[t*3+(j+1)%3]===inv[x]))j++; const co=f[t*3+(j+2)%3]; let c=map[co],s;
    const r=c>=0&&org[nx[n]]===c&&n!==p, l=c>=0&&org[p]===c&&n!==p;
    if(c<0){s=0;c=nw(co)} else if(r&&l)s=5; else if(r)s=1; else if(l)s=2; else {s=3;wr(wm-c)} sym.push(s);cnt[s]++; live[e]=0;
    if(r&&l){ const q=nx[n],w=pv[p]; live[n]=live[p]=0; if(q!==p){nx[w]=q;pv[q]=w;at[c]=q} }
    else if(r){ const q=nx[n];live[n]=0;const a=mk(x);pv[a]=p;nx[p]=a;nx[a]=q;pv[q]=a }
    else if(l){ const w=pv[p];live[p]=0;const b=mk(c);pv[b]=w;nx[w]=b;nx[b]=n;pv[n]=b }
    else { const g=s===3?at[c]:-1,ok=g>=0&&live[g];const a=mk(x),b=mk(c);pv[a]=p;nx[p]=a;nx[b]=n;pv[n]=b;
      if(ok){const w=pv[g];nx[a]=g;pv[g]=a;nx[w]=b;pv[b]=w}else{nx[a]=b;pv[b]=a} }
  }
  for(let i=0;i<nv;i++)if(map[i]<0)nw(i);
  const S=Uint8Array.from(sym),L=Uint8Array.from(lit); const d=unmesh(nv,nf,{sym:S,lit:L,s:0,l:0});
  const nvv=new Int16Array(nv*3); for(let i=0;i<nv;i++)for(let j=0;j<3;j++)nvv[i*3+j]=v[inv[i]*3+j];
  const lo=new Uint8Array(nv*3),hi=new Uint8Array(nv*3);
  for(let i=0;i<nv;i++){const a=d.par[i*3],b=d.par[i*3+1],o=d.par[i*3+2];for(let j=0;j<3;j++){const q=b>=0?nvv[a*3+j]+nvv[b*3+j]-nvv[o*3+j]:a>=0?nvv[a*3+j]:0;let r=nvv[i*3+j]-q; r=(r<<16)>>16; const z=((r<<1)^(r>>31))&0xffff;lo[j*nv+i]=z&255;hi[j*nv+i]=z>>8}}
  // verify
  const back=unverts(nv,d.par,lo,hi,0); for(let i=0;i<nv*3;i++)if(back[i]!==nvv[i])throw 'v mismatch '+i;
  const canon=(F,m)=>{const o=[];for(let t=0;t<nf;t++){let a=m?m[F[t*3]]:F[t*3],b=m?m[F[t*3+1]]:F[t*3+1],c=m?m[F[t*3+2]]:F[t*3+2];while(a>b||a>c){const q=a;a=b;b=c;c=q}o.push(a+','+b+','+c)}return o.sort().join(';')};
  if(canon(d.F)!==canon(f,map))throw 'f mismatch';
  return {S,L,lo,hi,map,inv,cnt};
}
module.exports={encMesh,gz};
if(require.main===module){
 const t=fs.readFileSync(process.argv[2],'utf8'), m=JSON.parse(/<script id="meta"[^>]*>([\s\S]*?)<\/script>/.exec(t)[1]), u=fs.readFileSync(process.argv[3]);
 let a={S:[],L:[],lo:[],hi:[]},c=[0,0,0,0,0,0,0], sf=0;
 for(const e of m.meshes){ const vb=u.subarray(e.v[0],e.v[0]+e.v[1]); const v=new Int16Array(new Uint8Array(vb).buffer), f=e.nv>65535?new Uint32Array(new Uint8Array(u.subarray(e.f[0],e.f[0]+e.f[1])).buffer):new Uint16Array(new Uint8Array(u.subarray(e.f[0],e.f[0]+e.f[1])).buffer);
  const r=encMesh(v,f,e.nv); for(const k in a)a[k].push(Buffer.from(r[k])); r.cnt.forEach((x,i)=>c[i]+=x); if(e.id==='surface')sf=['S','L','lo','hi'].map(k=>gz(Buffer.from(r[k]))) }
 console.log('C R L S none E seed',c); for(const k in a)console.log(k,Buffer.concat(a[k]).length,gz(Buffer.concat(a[k]))); console.log('surface',sf);
}
