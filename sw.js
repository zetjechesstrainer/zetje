// bewaart het hele spel, zodat het ook zonder internet werkt; het versienummer verandert bij elke aanpassing
const CACHE='zetje-c38cf8b84a',FILES=['./','download.html','manifest.webmanifest','puzzles.js','font.woff2','icons/192.png','icons/512.png','icons/apple.png','engine/stockfish-19-lite-single.js','engine/stockfish-19-lite-single.wasm','engine/Copying.txt'];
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
  e.respondWith(e.request.mode==='navigate'?pagina(e.request):caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
