// bewaart het hele spel, zodat het ook zonder internet werkt; het versienummer verandert bij elke aanpassing
const CACHE='zetje-cf3e25d9b4',FILES=['./','download.html','manifest.webmanifest','puzzles.js','font.woff2','icons/192.png','icons/512.png','icons/apple.png','engine/stockfish-19-lite-single.js','engine/stockfish-19-lite-single.wasm','engine/Copying.txt'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
