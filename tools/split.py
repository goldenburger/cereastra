"""python3 tools/split.py <single-file build.html>   (run tools/pack.js first, then compress /tmp/core.raw and /tmp/edges.raw)
Turns a single-file build into public/index.html plus the cached data files in public/a/."""
import re,sys,base64,hashlib,os,glob
s=open(sys.argv[1]).read(); A='public/a'; os.makedirs(A,exist_ok=True)
for f in glob.glob(A+'/*'): os.remove(f)
def put(name,ext,b):
    n=f'{name}-{hashlib.sha256(b).hexdigest()[:10]}.{ext}'; open(f'{A}/{n}','wb').write(b); return '/a/'+n
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
core=open('/tmp/core.gz','rb').read(); edges=open('/tmp/edges.gz','rb').read(); cu,eu=put('core','bin',core),put('edges','bin',edges)
m=re.search(r'data:image/webp;base64,([^)]+)',s); wu=put('load','webp',base64.b64decode(m[1])); s=s.replace(m[0],wu)
import gzip
b=re.search(r'<script id="blob"[^>]*>(.*?)</script>\n?',s,re.S); size=len(gzip.decompress(base64.b64decode(b[1].strip()))); s=s.replace(b[0],'')
hd=re.search(r"const STUDIO_HDR='([^']+)';\n",s); s=s.replace(hd[0],'')
sm=re.search(r"const STUDY_MAPS=\{.*?b64:'([^']+)'",s,re.S); s=s.replace(sm[1],open('/tmp/study.b64').read())
# fonts no longer hold up the first paint
f=re.search(r'<link href="(https://fonts.googleapis.com/css2[^"]+)" rel="stylesheet">',s)
s=s.replace(f[0],f'<link href="{f[1]}" rel="stylesheet" media="print" onload="this.media=\'all\'"><noscript><link href="{f[1]}" rel="stylesheet"></noscript>')
un=open('tools/unpack.js').read(); un=un[:un.index("if(typeof module")]
scr=re.findall(r'<script src="([^"]+)" integrity="([^"]+)" crossorigin="anonymous"',s); assert len(scr)==2
pre=''.join(f'<link rel="preload" as="script" href="{u}" integrity="{i}" crossorigin="anonymous" referrerpolicy="no-referrer">\n' for u,i in scr)
loader='''<link rel="preload" as="image" href="%s">
%s<script id="unpack">
%s</script>
<script>
/* The atlas data downloads while the page is still being read, and unpacks on a background thread.
   core = everything the first view needs. edges = the smooth-border detail, fetched straight after. */
window.__atlas=(function(){
  const CORE='%s', EDGES='%s', CSIZE=%d;
  const A={pct:0,on:null};
  const get=async(url,size,prog)=>{ for(let t=0;;t++){ try{ const r=await fetch(url); if(!r.ok)throw new Error('data '+r.status);
      if(!prog||!r.body)return new Uint8Array(await r.arrayBuffer());
      const rd=r.body.getReader(), parts=[]; let n=0; for(;;){ const {done,value}=await rd.read(); if(done)break; parts.push(value); n+=value.length; A.pct=Math.min(1,n/size); if(A.on)A.on(A.pct) }
      const u=new Uint8Array(n); let o=0; for(const p of parts){ u.set(p,o); o+=p.length } return u }
    catch(e){ if(t>=2)throw e; await new Promise(r=>setTimeout(r,600*(t+1))) } } };
  const gun=async u=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  /* the same job runs in a worker, or on the page itself if a worker can't start */
  const job=function(gun){ let L=null; return async(kind,u,lr)=>{ const d=await gun(u), h=openPack(d); if(kind==='core'){ const b=unpackCore(d,h[0],h[1]); L=new Uint8Array(b.slice(lr[0],lr[0]+lr[1])); return b } return unpackEdges(d,h[0],h[1],L).buffer } };
  let W=null, local=null, id=0; const wait={};
  try{ const src=document.getElementById('unpack').textContent+'\\nconst gun='+gun+';const run=('+job+')(gun);onmessage=async e=>{const [i,k,u,l]=e.data;try{const b=await run(k,u,l);postMessage([i,b],[b])}catch(x){postMessage([i,null,String(x)])}}';
    W=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'}))); W.onmessage=e=>{ const [i,b,x]=e.data, w=wait[i]; delete wait[i]; if(w)b?w[0](b):w[1](new Error(x)) };
    W.onerror=()=>{ W=null; for(const i in wait){ wait[i][1](new Error('worker')); delete wait[i] } } }catch(e){ W=null }
  const post=(k,u,l)=>new Promise((ok,no)=>{ if(!W)return no(new Error('worker')); wait[++id]=[ok,no]; W.postMessage([id,k,u,l]) });
  const LR=%s; let coreU=null;
  const viaPage=async(k,u)=>{ if(!local)local=job(gun); if(k==='edges')await local('core',coreU,LR); return local(k,u,LR) };
  const unpack=(k,u)=>post(k,u,LR).catch(()=>viaPage(k,u));
  A.core=(async()=>{ coreU=await get(CORE,CSIZE,true); A.got=performance.now()|0; const b=await unpack('core',coreU); A.ready=performance.now()|0; return b })();
  A.edges=A.core.then(async()=>{ const b=await unpack('edges',await get(EDGES)); A.edgesReady=performance.now()|0; coreU=null; if(W)W.terminate(); return new Uint8Array(b) });
  A.core.catch(()=>{ window.__fatal='The atlas data did not finish downloading. Check your connection and reload the page.' }); A.edges.catch(()=>{});
  return A;
})();
</script>
'''
import json
META=json.loads(re.search(r'<script id="meta"[^>]*>(.*?)</script>',s,re.S)[1]); hoff=(size+7)&~7
L=loader%(wu,pre,un,cu,eu,len(core),json.dumps(META['vol']['L']))
i=s.index('<link rel="preconnect" href="https://fonts.googleapis.com">'); s=s[:i]+L+s[i:]
a=s.index("setProg(8,'Reading the atlas…');"); z=s.index("setProg(55,'Building the brain…');")
s=s[:a]+"""setProg(Math.round(8+42*__atlas.pct),'Downloading the atlas…'); __atlas.on=p=>{ const i=document.querySelector('#load .lbar i'); if(i)i.style.width=Math.round(8+42*p)+'%' };
const buf=await __atlas.core; __atlas.on=null;
"""+s[z:]
sub("try{ const bin=atob(STUDIO_HDR), u=new Uint16Array(bin.length/2); for(let i=0;i<u.length;i++)u[i]=bin.charCodeAt(2*i)|(bin.charCodeAt(2*i+1)<<8);",f"try{{ const u=new Uint16Array(buf,{hoff},256*128*3);")
sub("const mr=V.M?view(Uint8Array,[V.M[0],nvx]):null, mg=V.M?view(Uint8Array,[V.M[0]+nvx,nvx]):null;","")
sub("a[o+1]=mr?mr[k]:Larr[k]; a[o+2]=mg?mg[k]:255;","a[o+1]=Larr[k]; a[o+2]=255;")
sub("t.unpackAlignment=1; t.needsUpdate=true; return t })();\nconst Dtex","t.unpackAlignment=1; t.needsUpdate=true;\n  /* starts with plain borders; the smooth-border detail drops in as soon as it arrives */\n  __atlas.edges.then(d=>{ t.image.data=d; t.needsUpdate=true; window.__edgesIn=true; try{ sliceDirty=true }catch(e){} },e=>console.warn('border detail did not load',e)); return t })();\nconst Dtex")
sub('setTimeout(rv,300) }','setTimeout(rv,60) }'); sub('setTimeout(go,60); else window.__introSkip=true }; setTimeout(go,160) }','setTimeout(go,60); else window.__introSkip=true }; setTimeout(go,160) }')
# piece labels: 60 points spread evenly over each region, so they no longer depend on vertex order
sub("if(a.length<60)a.push([new THREE.Vector3().fromBufferAttribute(P,i),new THREE.Vector3().fromBufferAttribute(N,i)]) }\n   PU.regions.forEach(R=>R.smp=smp.get(R.id)||[]);",
"a.push(i) }\n   PU.regions.forEach(R=>{ const a=smp.get(R.id)||[], k=Math.max(1,a.length/60); R.smp=[]; for(let q=0;q<a.length;q+=k){ const i=a[Math.floor(q)]; R.smp.push([new THREE.Vector3().fromBufferAttribute(P,i),new THREE.Vector3().fromBufferAttribute(N,i)]) } });")
sub("PU.regions=[...acc.values()].map(","PU.regions=[...acc.values()].sort((a,b)=>b.k-a.k).map(")
open('public/index.html','w').write(s); print('index',len(s)); [print(f,os.path.getsize(f)) for f in glob.glob(A+'/*')]
