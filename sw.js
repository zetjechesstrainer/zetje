// bewaart het hele spel, zodat het ook zonder internet werkt; het versienummer verandert bij elke aanpassing
const CACHE='zetje-9f452320e3',FILES=['./','download.html','manifest.webmanifest','puzzles.js','net.js','online-config.js','font.woff2','icons/192.png','icons/512.png','icons/apple.png','engine/stockfish-19-lite-single.js','engine/stockfish-19-lite-single.wasm','engine/stockfish-19-lite.js','engine/stockfish-19-lite.wasm','engine/Copying.txt'];
// met deze kopregels mag de engine meer rekenkernen gebruiken
const kop=r=>{
  if(!r||r.status!==200)return r;
  const h=new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');
  return new Response(r.body,{status:200,headers:h});
};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// pagina's: eerst de nieuwste van internet, na 3 seconden of zonder internet de opgeslagen versie
async function pagina(r){
  const c=await caches.open(CACHE),oud=await c.match(r,{ignoreSearch:true});
  try{
    const n=await Promise.race([fetch(r.url,{cache:'no-cache'}),new Promise((_,nee)=>setTimeout(nee,oud?3000:30000))]);
    if(n.ok)c.put(r.url.split(/[?#]/)[0],n.clone());
    if(n.ok||!oud)return n;
  }catch(e){if(!oud)throw e}
  return oud;
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith((e.request.mode==='navigate'?pagina(e.request):caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request))).then(kop));
});
