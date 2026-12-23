/* Cereastra atlas unpacker. Every step is lossless: the output matches the original data byte for byte. */
function unmesh(nv,nf,I){ /* walks outward from a first triangle; each symbol says how the next one joins on */
  const F=new Uint32Array(nf*3), par=new Int32Array(nv*3).fill(-1), at=new Int32Array(nv).fill(-1);
  const cap=nf*3+8, org=new Int32Array(cap), nx=new Int32Array(cap), pv=new Int32Array(cap), op=new Int32Array(cap), live=new Uint8Array(cap), st=new Int32Array(cap);
  const S=I.sym, L=I.lit; let sp=I.s, lp=I.l, wm=0, t=0, top=0, ne=0;
  const rd=()=>{ let n=0,s=0,b; do{ b=L[lp++]; n|=(b&127)<<s; s+=7 }while(b&128); return n };
  const mk=(o,p)=>{ org[ne]=o; op[ne]=p; live[ne]=1; at[o]=ne; st[top++]=ne; return ne++ };
  while(t<nf){
    if(top===0){ const v=[0,0,0]; for(let j=0;j<3;j++){ const d=rd(); if(d===0){ v[j]=wm++; if(v[j]>0)par[v[j]*3]=v[j]-1 } else v[j]=wm-d }
      const [x,y,z]=v; F[t*3]=x;F[t*3+1]=y;F[t*3+2]=z;t++; const c=mk(z,y),b=mk(y,x),a=mk(x,z); nx[a]=b;nx[b]=c;nx[c]=a;pv[b]=a;pv[c]=b;pv[a]=c; continue }
    const e=st[--top]; if(!live[e])continue; const s=S[sp++]; if(s===4)continue;
    const n=nx[e], p=pv[e], x=org[e], y=org[n], o=op[e]; let c,r=false,l=false;
    if(s===0){ c=wm++; par[c*3]=x;par[c*3+1]=y;par[c*3+2]=o } else if(s===1){ c=org[nx[n]]; r=true } else if(s===2){ c=org[p]; l=true } else if(s===5){ c=org[p]; r=l=true } else c=wm-rd();
    F[t*3]=y;F[t*3+1]=x;F[t*3+2]=c;t++; live[e]=0;
    if(r&&l){ const q=nx[n], w=pv[p]; live[n]=live[p]=0; if(q!==p){ nx[w]=q; pv[q]=w; at[c]=q } }
    else if(r){ const q=nx[n]; live[n]=0; const a=mk(x,y); pv[a]=p;nx[p]=a;nx[a]=q;pv[q]=a }
    else if(l){ const w=pv[p]; live[p]=0; const b=mk(c,x); pv[b]=w;nx[w]=b;nx[b]=n;pv[n]=b }
    else { const g=s===3?at[c]:-1, ok=g>=0&&live[g]; const a=mk(x,y), b=mk(c,x); pv[a]=p;nx[p]=a;nx[b]=n;pv[n]=b;
      if(ok){ const w=pv[g]; nx[a]=g;pv[g]=a;nx[w]=b;pv[b]=w } else { nx[a]=b;pv[b]=a } }
  }
  return {F,par,sp,lp,wm};
}
function unverts(nv,par,lo,hi,p){ const v=new Int16Array(nv*3);
  for(let i=0;i<nv;i++){ const a=par[i*3],b=par[i*3+1],o=par[i*3+2];
    for(let j=0;j<3;j++){ const q=b>=0?v[a*3+j]+v[b*3+j]-v[o*3+j]:a>=0?v[a*3+j]:0; const z=lo[p+j*nv+i]|(hi[p+j*nv+i]<<8); v[i*3+j]=q+((z>>1)^-(z&1)) } }
  return v }
/* volumes: weighted prediction from seven earlier neighbours; leftovers are sorted into streams by how busy the spot is */
function unvol(X,Y,Z,W,cl,B,off,mx){ const n=X*Y*Z, P=X+1, Q=P*(Y+1), a=new Uint8Array(Q*(Z+1)+1), out=new Uint8Array(n), p=off.slice(); let k=0;
  const [w0,w1,w2,w3,w4,w5,w6]=W;
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++){ let i=(z+1)*Q+(y+1)*P+1; for(let x=0;x<X;x++,i++){
    const A=a[i-1],b=a[i-P],c=a[i-Q],d=a[i-1-P],e=a[i-1-Q],f=a[i-P-Q],g=a[i-1-P-Q];
    let q=(w0*A+w1*b+w2*c+w3*d+w4*e+w5*f+w6*g+512)>>10; q=q<0?0:q>mx?mx:q;
    const s=cl[Math.abs(A-d)+Math.abs(b-d)+Math.abs(c-e)+Math.abs(A-e)+Math.abs(b-f)+Math.abs(c-f)+(A+b+c?1:0)];
    const r=B[p[s]++]; let v=q+((r>>1)^-(r&1)); v=((v%(mx+1))+(mx+1))%(mx+1); a[i]=v; out[k++]=v } }
  return out }
/* border strength: 16 levels, stored only where a runner-up region exists */
function unmr(X,Y,Z,L,B,off,esc){ const P=X+2,Q=P*(Y+2),l=new Uint8Array(Q*(Z+2)),m=new Uint8Array(Q*(Z+2)),out=new Uint8Array(X*Y*Z),p=off.slice(),c=new Int32Array(10); let k=0;
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)l.set(L.subarray(X*(y+Y*z),X*(y+Y*z)+X),(z+1)*Q+(y+1)*P+1);
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++){ let i=(z+1)*Q+(y+1)*P+1; for(let x=0;x<X;x++,i++,k++){ const me=l[i];
    const s=(me!==l[i-1]||me!==l[i+1]||me!==l[i-P]||me!==l[i+P]||me!==l[i-Q]||me!==l[i+Q]?8:0)+(m[i-1]!==l[i-1]?4:0)+(m[i-P]!==l[i-P]?2:0)+(m[i-Q]!==l[i-Q]?1:0);
    let r=B[p[s]++], v=me; if(r===255)v=B[esc++]; else if(r>0){ c[0]=m[i-1];c[1]=m[i-P];c[2]=m[i-Q];c[3]=l[i-1];c[4]=l[i+1];c[5]=l[i-P];c[6]=l[i+P];c[7]=l[i-Q];c[8]=l[i+Q];
      for(let j=0;;j++){ const q=c[j]; let dup=q===me; for(let h=0;h<j&&!dup;h++)dup=c[h]===q; if(!dup&&--r===0){ v=q; break } } }
    m[i]=v; out[k]=v } }
  return out }
function unmg(X,Y,Z,L,mr,W,cl,B,off){ const P=X+1,Q=P*(Y+1),a=new Uint8Array(Q*(Z+1)+1).fill(15),out=new Uint8Array(X*Y*Z).fill(15),p=off.slice(); let k=0; const [w0,w1,w2,w3,w4,w5,w6]=W;
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++){ let i=(z+1)*Q+(y+1)*P+1; for(let x=0;x<X;x++,i++,k++){ if(mr[k]===L[k])continue;
    const A=a[i-1],b=a[i-P],c=a[i-Q],d=a[i-1-P],e=a[i-1-Q],f=a[i-P-Q]; let q=(w0*A+w1*b+w2*c+w3*d+w4*e+w5*f+w6+512)>>10; q=q<0?0:q>14?14:q;
    let v=B[p[cl[Math.abs(A-d)+Math.abs(b-d)+Math.abs(c-e)]]++]+q; if(v>14)v-=15; a[i]=v; out[k]=v } }
  return out }
/* file layout: u32 header length, JSON header, then the streams, gzipped as one */
function unpackCore(u,H,base){ const out=new ArrayBuffer(H.size), O=new Uint8Array(out), S=n=>base+H.s[n];
  let sp=S('S'), lp=S('L'), vp=0, ap=S('A');
  for(const e of H.meshes){ const r=unmesh(e.nv,e.nf,{sym:u,lit:u,s:sp,l:lp}); sp=r.sp; lp=r.lp;
    const v=unverts(e.nv,r.par,u.subarray(S('lo')),u.subarray(S('hi')),vp); vp+=e.nv*3; new Int16Array(out,e.v,e.nv*3).set(v);
    (e.nv>65535?new Uint32Array(out,e.f,e.nf*3):new Uint16Array(out,e.f,e.nf*3)).set(r.F);
    for(const o of e.a){ O.set(u.subarray(ap,ap+e.nv),o); ap+=e.nv } }
  for(const o of H.vols){ O.set(unvol(o.d[0],o.d[1],o.d[2],o.W,o.cl,u,o.off.map(x=>x+base),255),o.o) }
  for(const o of H.raw){ O.set(u.subarray(base+o.p,base+o.p+o.n),o.o) }
  { const h=H.hdr, p=base+h.p; for(let i=0;i<h.n;i++){ O[h.o+2*i]=u[p+i]; O[h.o+2*i+1]=u[p+h.n+i] } }
  return out }
function unpackEdges(u,H,base,L){ const n=H.d[0]*H.d[1]*H.d[2], mr=unmr(H.d[0],H.d[1],H.d[2],L,u,H.r.map(x=>x+base),base+H.esc), mg=unmg(H.d[0],H.d[1],H.d[2],L,mr,H.W,H.cl,u,H.off.map(x=>x+base)), a=new Uint8Array(n*4);
  for(let k=0,o=0;k<n;k++,o+=4){ a[o]=L[k]; a[o+1]=mr[k]; a[o+2]=H.lv[mg[k]]; a[o+3]=255 } return a }
function openPack(u){ const n=new DataView(u.buffer,u.byteOffset).getUint32(0,true); return [JSON.parse(new TextDecoder().decode(u.subarray(4,4+n))),4+n] }
if(typeof module!=='undefined')module.exports={unmesh,unverts,unvol,unmg,unpackCore,unpackEdges,openPack};
