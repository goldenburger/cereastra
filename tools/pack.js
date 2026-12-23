/* node tools/pack.js <single-file build.html> <out dir>
   Splits a single-file Cereastra build into compact data files. Lossless, and checked on every run. */
const fs=require('fs'),zlib=require('zlib'),crypto=require('crypto'),path=require('path');
const {encMesh}=require('./meshpack.js'),U=require('./unpack.js');
const html=fs.readFileSync(process.argv[2],'utf8'),dir=process.argv[3]; fs.mkdirSync(dir,{recursive:true});
const pick=re=>{const m=re.exec(html);if(!m)throw 'missing '+re;return m[1]};
const META=JSON.parse(pick(/<script id="meta"[^>]*>([\s\S]*?)<\/script>/)), src=zlib.gunzipSync(Buffer.from(pick(/<script id="blob"[^>]*>([\s\S]*?)<\/script>/).trim(),'base64')), hdr=Buffer.from(pick(/const STUDIO_HDR='([^']+)'/),'base64');
const cp=(o,n)=>new Uint8Array(src.subarray(o,o+n));
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=0;r<n;r++)if(r!==i){const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}return b.map((x,i)=>x/A[i][i])}
const TH=[2,6,12,20,32,48,72,110,170,260]; const cls=(max,th)=>Array.from({length:max+1},(_,g)=>g===0?0:1+th.filter(t=>g>=t).length);
function encVol(v,[X,Y,Z],mask){ /* mask => border-strength variant */
  const P=X+1,Q=P*(Y+1),bg=mask?15:0,a=new Uint8Array(Q*(Z+1)+1).fill(bg); let k=0;
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++,k++)a[(z+1)*Q+(y+1)*P+1+x]=v[k];
  const nb=i=>[a[i-1],a[i-P],a[i-Q],a[i-1-P],a[i-1-Q],a[i-P-Q],mask?1:a[i-1-P-Q]];
  const AA=Array.from({length:7},()=>Array(7).fill(0)),bb=Array(7).fill(0);
  const each=f=>{let k=0;for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++,k++)if(!mask||mask[k])f((z+1)*Q+(y+1)*P+1+x)};
  each(i=>{const N=nb(i);for(let r=0;r<7;r++){bb[r]+=N[r]*a[i];for(let c=0;c<7;c++)AA[r][c]+=N[r]*N[c]}});
  const W=solve(AA,bb).map(x=>Math.round(x*1024)); const cl=mask?cls(45,[1,3,6,10,15]):cls(6*255+1,TH), st=Array.from({length:12},()=>[]);
  each(i=>{const N=nb(i),[A,b,c,d,e,f]=N; let q=0;for(let r=0;r<7;r++)q+=W[r]*N[r]; q=(q+512)>>10; const mx=mask?14:255; q=q<0?0:q>mx?mx:q;
    if(mask){ st[cl[Math.abs(A-d)+Math.abs(b-d)+Math.abs(c-e)]].push((a[i]-q+15)%15) }
    else { let r=a[i]-q; r=((r+128)&255)-128; st[cl[Math.abs(A-d)+Math.abs(b-d)+Math.abs(c-e)+Math.abs(A-e)+Math.abs(b-f)+Math.abs(c-f)+(A+b+c?1:0)]].push(((r<<1)^(r>>31))&255) } });
  return {W,cl,st:st.map(x=>Uint8Array.from(x))} }
function encMr(mr,L,[X,Y,Z]){ const P=X+2,Q=P*(Y+2),l=new Uint8Array(Q*(Z+2)),m=l.slice(),st=Array.from({length:16},()=>[]),esc=[]; let k=0;
  const it=f=>{let k=0;for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++,k++)f((z+1)*Q+(y+1)*P+1+x,k)}; it((i,k)=>{l[i]=L[k];m[i]=mr[k]});
  it((i,k)=>{const me=l[i],nb=[-1,1,-P,P,-Q,Q].map(d=>l[i+d]); const s=(nb.some(q=>q!==me)?8:0)+(m[i-1]!==l[i-1]?4:0)+(m[i-P]!==l[i-P]?2:0)+(m[i-Q]!==l[i-Q]?1:0); let r=0;
    if(m[i]!==me){const c=[...new Set([m[i-1],m[i-P],m[i-Q],...nb])].filter(q=>q!==me),j=c.indexOf(m[i]);r=j<0?255:j+1;if(j<0)esc.push(m[i])} st[s].push(r)});
  console.log('escapes',esc.length);return {st:st.map(x=>Uint8Array.from(x)),esc:Uint8Array.from(esc)} }
class Out{constructor(){this.p=[];this.n=0} add(b){const o=this.n;this.p.push(Buffer.from(b.buffer,b.byteOffset,b.byteLength));this.n+=b.byteLength;return o}}
const write=(name,H,o)=>{const j=Buffer.from(JSON.stringify(H)),l=Buffer.alloc(4);l.writeUInt32LE(j.length);const raw=Buffer.concat([l,j,...o.p]);fs.writeFileSync('/tmp/'+name+'.raw',raw);return raw};
// ---- core
const H={size:src.length+hdr.length+8,s:{},meshes:[],vols:[],raw:[]},o=new Out(),B={S:[],L:[],lo:[],hi:[],A:[]},maps={};
const want=Buffer.alloc(H.size); src.copy(want);
for(const e of META.meshes){const v=new Int16Array(cp(...e.v).buffer),I=e.nv>65535?Uint32Array:Uint16Array,f=new I(cp(...e.f).buffer),r=encMesh(v,f,e.nv);maps[e.id]=r.map;
  for(const k of ['S','L','lo','hi'])B[k].push(r[k]); const a=[];
  for(const k of ['lab','ao','plab'])if(e[k]){const x=cp(...e[k]),y=new Uint8Array(e.nv);for(let i=0;i<e.nv;i++)y[i]=x[r.inv[i]];B.A.push(y);a.push(e[k][0]);Buffer.from(y).copy(want,e[k][0])}
  const par=U.unmesh(e.nv,f.length/3,{sym:r.S,lit:r.L,s:0,l:0}); const nv=new Int16Array(e.nv*3);for(let i=0;i<e.nv;i++)for(let j=0;j<3;j++)nv[i*3+j]=v[r.inv[i]*3+j]; Buffer.from(nv.buffer).copy(want,e.v[0]);Buffer.from(I.from(par.F).buffer).copy(want,e.f[0]);
  H.meshes.push({nv:e.nv,nf:f.length/3,v:e.v[0],f:e.f[0],a})}
for(const k in B)H.s[k]=o.add(new Uint8Array(Buffer.concat(B[k].map(x=>Buffer.from(x)))));
const V=META.vol,VD=META.vd,HD=META.head;
for(const [r,d] of [[V.T,V.dims],[V.D,V.dims],[HD.H,HD.dims],[VD.A,VD.dims],[VD.B,VD.dims]]){const e=encVol(cp(...r),d);H.vols.push({d,o:r[0],W:e.W,cl:e.cl,off:e.st.map(s=>o.add(s))})}
for(const r of [V.L,V.V,VD.C])H.raw.push({p:o.add(cp(...r)),n:r[1],o:r[0]});
const hOff=(src.length+7)&~7; const hp=new Uint8Array(hdr.length),hn=hdr.length/2;for(let i=0;i<hn;i++){hp[i]=hdr[2*i];hp[hn+i]=hdr[2*i+1]} hdr.copy(want,hOff); H.hdr={p:o.add(hp),n:hn,o:hOff};
want.fill(0,V.M[0],V.M[0]+V.M[1]);
const core=write('core',H,o);
// ---- edges
const n=V.M[1]/2,mr=cp(V.M[0],n),mg=cp(V.M[0]+n,n),lv=[...new Set(mg)].sort((a,b)=>a-b),ix=mg.map(x=>lv.indexOf(x)); if(lv.length!==16)throw 'levels';
const Lb=cp(...V.L),mk=new Uint8Array(n);for(let i=0;i<n;i++){mk[i]=mr[i]!==Lb[i]?1:0;if(!mk[i]!==(ix[i]===15))throw 'mask'}
const R=encMr(mr,Lb,V.dims);
const oe=new Out(),HE={d:V.dims,lv}; HE.r=R.st.map(s=>oe.add(s));HE.esc=oe.add(R.esc); {const e=encVol(ix,V.dims,mk);HE.W=e.W;HE.cl=e.cl;HE.off=e.st.map(s=>oe.add(s))}
const edges=write('edges',HE,oe);
// ---- check
{const u=new Uint8Array(core),[h,b]=U.openPack(u);let t=Date.now();const got=Buffer.from(U.unpackCore(u,h,b));console.log('core unpack ms',Date.now()-t);if(Buffer.compare(got,want))throw 'core differs';
 const w=new Uint8Array(edges),[h2,b2]=U.openPack(w);t=Date.now();const L=cp(...V.L),e=U.unpackEdges(w,h2,b2,L);console.log('edges unpack ms',Date.now()-t);for(let i=0;i<n;i++)if(e[i*4]!==L[i]||e[i*4+1]!==mr[i]||e[i*4+2]!==mg[i])throw 'edges differ '+i;}
console.log('round trip identical');
// ---- study maps point at vertex numbers, so renumber them the same way
let sm=pick(/(const STUDY_MAPS=\{[\s\S]*?\n[^\n]*b64:'[^']+')/); const list=JSON.parse(/meshes:(\[[^\]]+\])/.exec(sm)[1]),b0=/b64:'([^']+)'/.exec(sm)[1],s=Buffer.from(b0,'base64');
let p=0;const rd=()=>{let n=0,h=0,b;do{b=s[p++];n+=(b&127)*2**h;h+=7}while(b&128);return n},out=[],wr=n=>{while(n>127){out.push(n&127|128);n>>>=7}out.push(n)};
for(const id of list){const c=rd(),q=[];let v=0;for(let k=0;k<c;k++){v+=rd();q.push([maps[id][v],0])}for(let k=0;k<c;k++)q[k][1]=s[p++];q.sort((a,b)=>a[0]-b[0]);wr(c);let l=0;for(const [i] of q){wr(i-l);l=i}for(const [,x] of q)out.push(x)}
if(p!==s.length)throw 'study map length '+p+' '+s.length;
fs.writeFileSync('/tmp/study.b64',Buffer.from(out).toString('base64'));
