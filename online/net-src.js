import {initializeApp} from 'firebase/app';
import {initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,connectAuthEmulator,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,onAuthStateChanged,EmailAuthProvider,reauthenticateWithCredential,deleteUser} from 'firebase/auth';
import {groet,pakt,verliest,antwoord,SCHAAK,WINT,VERLIEST,GELIJK,JA,NEE} from './bots.js';
import {getDatabase,connectDatabaseEmulator,ref,get,set,update,remove,onValue,onDisconnect,serverTimestamp,push,forceWebSockets} from 'firebase/database';

// Online spelen: inloggen met een bijnaam, vrienden, uitnodigingen en partijen.
// De zetten en tijden staan in de database; beide spelers rekenen de stand zelf uit.
// de andere verbindingsmethode laadt losse scripts en die houdt de app tegen
forceWebSockets();
const conf=window.ZETJE_ONLINE,app=initializeApp(conf),auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence]}),db=getDatabase(app);
if(conf.test){connectAuthEmulator(auth,'http://127.0.0.1:'+conf.test[0],{disableWarnings:true});connectDatabaseEmulator(db,'127.0.0.1',conf.test[1])}
const r=p=>ref(db,p),lees=async p=>(await get(r(p))).val(),hoofd=document.querySelector('main');
const el=(soort,tekst,klas)=>{const e=document.createElement(soort);if(tekst)e.textContent=tekst;if(klas)e.className=klas;return e};
const knop=(tekst,doe,klas)=>{const b=el('button',tekst,klas);b.onclick=async()=>{b.disabled=true;try{await doe()}catch(e){melding(fout(e))}b.disabled=false};return b};
const TEMPO=Object.fromEntries([...$('tempo').options].map(o=>[o.value,o.text]));
let botTimer=0,ik=null,naam='',offset=0,uit=[],vrienden={},aanvragen={},speelt={},speeltNu=null,uitnodigingen={},namen={},online={},gevraagd={},zoekt=null,bericht='',netTempo='600,0',maak=false,bezigAccount=false,bekend=false;
onValue(r('.info/serverTimeOffset'),s=>{offset=s.val()||0});
const nu=()=>Date.now()+offset;
function fout(e){
  const c=String(e&&(e.code||e.message)||e);
  if(/email-already/.test(c))return 'That name is taken. Pick another one.';
  if(/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c))return 'That name and password do not match.';
  if(/weak-password/.test(c))return 'Use at least 6 characters for your password.';
  if(/too-many/.test(c))return 'Too many tries. Wait a few minutes.';
  if(/network|offline|disconnected/i.test(c))return 'No connection. Check your internet and try again.';
  if(/permission/i.test(c))return 'That is not possible right now. Try again.';
  return e&&e.mens||'Something went wrong. Try again.';
}
const mens=t=>Object.assign(new Error(t),{mens:t});
function melding(t){bericht=t;teken()}
const naamVan=async u=>{
  if(namen[u])return namen[u];
  const n=await lees('users/'+u+'/name');
  return n?namen[u]=n:'Unknown';
};
const GESLOTEN='The database is still locked. The owner has to publish the rules in Firebase.';
// naam vastleggen; na het aanmaken kan de database je even nog niet herkennen, dus een paar keer proberen
async function legVast(user,n){
  for(let i=0;;i++)try{
    return await update(r('/'),{['names/'+n.toLowerCase()]:user.uid,['users/'+user.uid+'/name']:n});
  }catch(e){
    if(i===3)throw /permission/i.test(e.code||e.message)?mens(GESLOTEN):e;
    await new Promise(k=>setTimeout(k,500*(i+1)));
  }
}
const adres=n=>n.toLowerCase()+'@zetje.example';

/* account */
async function inloggen(n,w,nieuw){
  n=n.trim();
  if(!/^[A-Za-z0-9_-]{3,16}$/.test(n))throw mens('Use 3 to 16 letters, numbers, - or _ for your name.');
  bericht='';
  if(!nieuw)return void await signInWithEmailAndPassword(auth,adres(n),w);
  bezigAccount=true;
  try{
    const {user}=await createUserWithEmailAndPassword(auth,adres(n),w);
    bezigAccount=false;
    try{localStorage.setItem('netNaam',n)}catch{}
    await binnen(user);
  }finally{bezigAccount=false}
}
function luister(p,f){uit.push(onValue(r(p),s=>f(s.val()),()=>{}))}
async function binnen(user){
  uit.forEach(f=>f());uit=[];
  ik=user&&user.uid;vrienden={};aanvragen={};uitnodigingen={};online={};speelt={};gevraagd={};zoekt=null;regelsOud=false;
  try{if(ik)localStorage.setItem('netIn','1');else localStorage.removeItem('netIn')}catch{}
  if(!ik){naam='';return teken()}
  naam=user.email.split('@')[0];
  try{
    let n=await lees('users/'+ik+'/name').catch(e=>{if(/permission/i.test(e.code||e.message))return null;throw e});
    if(!n){
      // nieuw account, of een account waarvan het aanmaken halverwege stopte
      let w;try{w=localStorage.getItem('netNaam')}catch{}
      n=w&&w.toLowerCase()===naam?w:naam;
      await legVast(user,n);
    }
    naam=namen[user.uid]=n;
  }catch(e){
    if(ik===user.uid)melding(fout(e));
    return;
  }
  if(ik!==user.uid)return;
  uit.push(onValue(r('.info/connected'),s=>{
    if(!s.val()||!ik)return;
    onDisconnect(r('status/'+ik)).remove();
    set(r('status/'+ik),serverTimestamp()).catch(()=>{});
    if(speeltNu)meldSpel(speeltNu);
  }));
  const volg={};
  luister('friends/'+ik,async v=>{
    vrienden=v||{};
    for(const u of Object.keys(vrienden)){
      await naamVan(u);
      if(!volg[u]){volg[u]=1;luister('status/'+u,s=>{online[u]=!!s;teken()});luister('playing/'+u,s=>{speelt[u]=s;teken()})}
    }
    teken();
    if(net)tekenChat();
  });
  scores={};
  uit.push(onValue(r('ratings/'+ik),s=>{scores=s.val()||{};teken()},()=>{regelsOud=true;teken()}));
  uit.push(onValue(r('bots'),s=>{botElo=s.val()||{}},()=>{regelsOud=true;teken()}));
  luister('leer',v=>{geleerd=v||{}});
  luister('requests/'+ik,async v=>{aanvragen=v||{};await Promise.all(Object.keys(aanvragen).map(naamVan));teken()});
  luister('invites/'+ik,async v=>{
    uitnodigingen=Object.fromEntries(Object.entries(v||{}).filter(([,i])=>nu()-i.at<6e5));
    await Promise.all(Object.keys(uitnodigingen).map(naamVan));teken();
  });
  // iemand nam mijn uitnodiging aan of vond mij in de wachtrij
  luister('match/'+ik,async g=>{
    if(!g)return;
    await remove(r('match/'+ik)).catch(()=>{});
    if(net&&!over&&!net.bot&&!net.kijker)return;
    stopZoeken(true);
    open(g).catch(()=>{});
  });
  teken();
  let g;try{g=localStorage.getItem('netSpel')}catch{}
  if(g&&!net){
    const s=await lees('games/'+g).catch(()=>null);
    if(s&&!s.end&&nu()-s.at<72e5)hervat=g;else vergeet();
    teken();
  }
  if(!net&&!hervat){
    // een botpartij die nog openstaat: verder spelen, of na twee uur verloren
    const s=await lees('botspel/'+ik).catch(()=>null);
    if(s&&!s.end&&s.m&&TEGEN[s.i]&&nu()-s.at<72e5){if(!net)hervat={bot:s};teken()}
    else if(s&&!s.r)ruimBot().catch(()=>{});
  }
}
let hervat=null;
const vergeet=()=>{hervat=null;try{localStorage.removeItem('netSpel')}catch{}};
onAuthStateChanged(auth,u=>{bekend=true;if(!bezigAccount)binnen(u).catch(()=>{})});
async function uitloggen(){
  await stopZoeken();
  if(ik)await remove(r('status/'+ik)).catch(()=>{});
  await signOut(auth);
}
async function wegAccount(w){
  const u=auth.currentUser;
  await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,w));
  await stopZoeken();
  const weg={};
  for(const f of Object.keys(vrienden)){weg['friends/'+ik+'/'+f]=null;weg['friends/'+f+'/'+ik]=null}
  for(const f of Object.keys(aanvragen))weg['requests/'+ik+'/'+f]=null;
  for(const f of Object.keys(uitnodigingen))weg['invites/'+ik+'/'+f]=null;
  for(const s of ['rapid','blitz','bullet'])weg['ratings/'+ik+'/'+s]=null;
  weg['playing/'+ik]=null;weg['botspel/'+ik]=null;weg['status/'+ik]=null;weg['users/'+ik]=null;weg['names/'+naam.toLowerCase()]=null;
  await update(r('/'),weg);
  await deleteUser(u);
  bericht='Your account is deleted.';teken();
}

/* vrienden en uitnodigen */
async function voegToe(n){
  n=n.trim();
  if(!/^[A-Za-z0-9_-]{3,16}$/.test(n))throw mens('Type the exact name of your friend.');
  const u=await lees('names/'+n.toLowerCase());
  if(!u)throw mens('Nobody is called '+n+'. Check the spelling.');
  if(u===ik)throw mens('That is you.');
  if(vrienden[u])throw mens('You are already friends.');
  if(aanvragen[u])return neemAan(u);
  await set(r('requests/'+u+'/'+ik),true);
  melding('Request sent to '+await naamVan(u)+'.');
}
const neemAan=u=>update(r('/'),{['friends/'+ik+'/'+u]:true,['friends/'+u+'/'+ik]:true,['requests/'+ik+'/'+u]:null});
const wijsAf=u=>remove(r('requests/'+ik+'/'+u));
const ontvriend=u=>update(r('/'),{['friends/'+ik+'/'+u]:null,['friends/'+u+'/'+ik]:null});
async function nodigUit(u){
  const p=r('invites/'+u+'/'+ik);
  await onDisconnect(p).remove();
  await set(p,{t:netTempo,at:serverTimestamp()});
  gevraagd[u]=true;
  // verdwijnt de uitnodiging, dan is hij aangenomen (partij start) of geweigerd
  const stop=onValue(p,s=>{
    if(s.exists())return;
    setTimeout(()=>stop());
    if(!gevraagd[u])return;
    delete gevraagd[u];
    setTimeout(()=>{if(net)teken();else melding(namen[u]+' did not accept your invite.')},900);
  },()=>{});
  melding('Invited '+namen[u]+' for '+TEMPO[netTempo]+'. The game starts when they accept.');
}
async function trekIn(u){delete gevraagd[u];await remove(r('invites/'+u+'/'+ik));melding('')}
async function maakSpel(ander,t,extra){
  const g=push(r('games')).key,wit=Math.random()<.5;
  await update(r('/'),{['games/'+g]:{w:wit?ik:ander,b:wit?ander:ik,t,at:serverTimestamp()},['match/'+ander]:g,...extra});
  await stopZoeken();
  await open(g);
}
async function accepteer(u){
  const i=uitnodigingen[u];
  if(!i)return;
  if(!TEMPO[i.t])throw mens('Update the app to play this game.');
  await maakSpel(u,i.t,{['invites/'+ik+'/'+u]:null});
}
const weiger=u=>remove(r('invites/'+ik+'/'+u));

/* willekeurige tegenstander */
async function zoek(){
  const t=netTempo;
  for(let poging=0;poging<4;poging++){
    const q=await lees('queue/'+t);
    try{
      if(q&&q.uid!==ik&&nu()-q.at<6e5){await maakSpel(q.uid,t,{['queue/'+t]:null});return}
      await set(r('queue/'+t),{uid:ik,at:serverTimestamp()});
      zoekt=t;bericht='';teken();
      clearTimeout(botTimer);botTimer=setTimeout(()=>toevalsBot(t),(window.ZETJE_ONLINE.botNa||12000)+Math.random()*8000*(window.ZETJE_ONLINE.botNa?0:1));
      // pas opruimen instellen als je in de rij staat; is er al een tegenstander, dan hoeft het niet meer
      await onDisconnect(r('queue/'+t)).remove().catch(()=>{});
      return;
    }catch(e){
      // iemand anders was net sneller: opnieuw kijken
      await onDisconnect(r('queue/'+t)).cancel().catch(()=>{});
      if(poging===3)throw e;
      await new Promise(k=>setTimeout(k,250+Math.random()*400));
    }
  }
}
async function stopZoeken(al){
  const t=zoekt;zoekt=null;clearTimeout(botTimer);
  if(!t)return;
  await onDisconnect(r('queue/'+t)).cancel().catch(()=>{});
  if(!al)await remove(r('queue/'+t)).catch(()=>{});
  teken();
}

/* de partij */
let spel=null,stopSpel=null,stopChat=null,oud=null,scores={},regelsOud=false;
const soortVan=t=>{const s=+t.split(',')[0];return s<180?'bullet':s<600?'blitz':'rapid'};
const elo=v=>v&&v.e||300;
const scoreVan=async(u,s)=>{try{return await lees('ratings/'+u+'/'+s)}catch(e){if(/permission/i.test(e.code||e.message))regelsOud=true;return null}};
const anderKant=u=>u===spel.w?'b':'w';
// uitslag verwerken: een van beide spelers schrijft in een keer de Elo van allebei
async function verreken(){
  if(net&&net.kijker)return;
  if(net)meldSpel(null);
  if(net&&net.bot)return verrekenBot();
  if(!net||net.verwerkt||!spel.end||!/^[wbd]$/.test(spel.end.win)||zetten().length<2)return;
  net.verwerkt=true;
  const n=net,g=n.id,s=spel,srt=soortVan(s.t),win=s.end.win,mij=s.w===ik?'w':'b';
  if(win!=='d'&&win!==mij)await new Promise(k=>setTimeout(k,1500));
  for(let i=0;i<3;i++){
    if(await lees('games/'+g+'/r').catch(()=>null))break;
    const a=await scoreVan(s.w,srt),b=await scoreVan(s.b,srt),punt=win==='d'?.5:win==='w'?1:0,kans=1/(1+10**((elo(b)-elo(a))/400));
    try{await update(r('/'),{['ratings/'+s.w+'/'+srt]:nieuweElo(a,punt,kans,g),['ratings/'+s.b+'/'+srt]:nieuweElo(b,1-punt,1-kans,g),['games/'+g+'/r']:true});telPartij();break}
    catch{await new Promise(k=>setTimeout(k,500+Math.random()*500))}
  }
  const na=await scoreVan(ik,srt);
  if(!na||na.g!==g||net!==n)return;
  tekstElo(n,srt,na.e);
}

/* chat: vrienden mogen typen, onbekenden alleen vaste berichten; de berichten verdwijnen na de partij */
const SNEL=['Hi!','Good luck!','Nice move!','Oops!','Thanks!','Good game!','One more?','Bye!'];
let chat={},stilte=false;
const nieuweElo=(v,p,k,g)=>({e:Math.max(100,elo(v)+Math.round((v&&v.n>=10?32:64)*(p-k))),n:(v&&v.n||0)+1,g});
const kansVan=(a,b)=>1/(1+10**((b-a)/400));
const tekstElo=(n,srt,na)=>{
  const d=na-n.elo[0];
  n.elo[0]=na;
  over+=' Your online '+srt+' Elo is now '+na+' ('+(d<0?'\u2212'+-d:'+'+d)+').';
  draw();
  if(!hist.rev&&!hist.bezig)say(over,n.knoppen(),true);
};
// vrienden zien waar je speelt en kunnen dan meekijken
function meldSpel(v){
  speeltNu=v;
  if(!ik)return;
  const p=r('playing/'+ik);
  if(v)set(p,v).then(()=>onDisconnect(p).remove()).catch(()=>{});
  else remove(p).catch(()=>{});
}
const mijnVriend=()=>net&&(net.bot||vrienden[net.ander]);
async function zeg(b){
  if(net.bot){
    lokaal(ik,b.x??SNEL[b.q]);
    return botZegt(antwoord(b.x??SNEL[b.q]),true);
  }
  const g=net.id;
  try{await set(push(r('chats/'+g)),{p:ik,at:serverTimestamp(),...b})}
  catch(e){chatFout(/permission/i.test(e.code||e.message)?'Your message was not sent.':fout(e))}
}
/* bots: de zetten komen van je eigen apparaat, de Elo staat in de database */
const lokaal=(p,x)=>{chat['m'+String(Object.keys(chat).length).padStart(4,'0')]={p,x};tekenChat()};
function botZegt(x,zeker){
  const n=net;
  // niet bij elke zet praten
  if(!zeker&&(hist.length-n.laatst<5||Math.random()<.35))return;
  n.laatst=hist.length;
  setTimeout(()=>{if(net===n)lokaal('bot',x)},700+Math.random()*1300);
}
// reactie op de zet die net gedaan is
function botReageert(vanBot){
  const h=hist.at(-1),stuk=h&&h.s.b[last.t],echt=stuk&&stuk.toLowerCase()!=='p';
  if(over)return;
  if(echt)botZegt((vanBot?pakt:verliest)(net.bot-1));
  else if(vanBot&&check(S))botZegt(SCHAAK[Math.random()*SCHAAK.length|0]);
}
const uitBot=(how,by,win)=>{spel.end={how,by,win};bijwerken()};
// niemand gevonden: een willekeurige bot; meestal ongeveer jouw niveau, soms veel beter of slechter
async function toevalsBot(t){
  if(zoekt!==t||net&&!over)return;
  await stopZoeken();
  // net toch een echte speler gevonden, of alweer weg uit het scherm
  if(net||zoekt||!ik||!hoofd.classList.contains('lobby'))return;
  const e=elo(scores[soortVan(t)]),w=TEGEN.map((b,i)=>Math.exp(-Math.abs(botE(i)-e)/300)+.05);
  let x=Math.random()*w.reduce((a,b)=>a+b),i=0;
  while((x-=w[i])>0&&i<w.length-1)i++;
  await speelBot(i,t);
}
let botElo={},geleerd={};
const basis=i=>TEGEN[i][3]>0?TEGEN[i][3]:3200,botE=i=>botElo[i]?botElo[i].e:basis(i);
const alsSpel=(s,u)=>({w:s.k==='w'?u:'bot',b:s.k==='w'?'bot':u,t:s.t,at:s.at,m:s.m||{},end:s.end});
async function speelBot(i,t){
  await ruimBot().catch(()=>{});
  if(net&&!over)return;
  const s={i,k:Math.random()<.5?'w':'b',s:soortVan(t),t,e:botE(i)};
  set(r('botspel/'+ik),{...s,at:serverTimestamp()}).then(()=>{if(net&&net.bot&&!over)meldSpel('bot')}).catch(()=>{});
  startBot({...s,at:nu()});
  botZegt(groet(i),true);
}
function startBot(s){
  const i=s.i,b=TEGEN[i];
  begin(alsSpel(s,ik),{id:null,bot:i+1,rec:s,laatst:-9,naam:b[0],ander:'bot',elo:[elo(scores[s.s])],mijn:()=>' ('+net.elo[0]+')',denk:()=>{
    const n=net,hier=S;
    if(hist.length)botReageert(false);
    clearTimeout(timer);
    timer=setTimeout(async()=>{
      // de opening komt uit wat de bots samen geleerd hebben
      const lijn=i>5&&leerLijn(zetten().map(z=>z.u.slice(0,4)),S.w?'w':'b',i,n.lijn);
      $('opn').value=n.lijn=lijn?lijn[0]:'';
      const m=await botZet();
      if(net!==n||S!==hier||over)return;
      botSchrijf(hist.length,uci(m),'bot');
      bijwerken();
      if(net===n&&!over)botReageert(true);
    },denkTijd());
  },knoppen:()=>[['Play again',()=>speelBot(i,s.t)],['Back to online',()=>sluit()]]},b[0]+' ('+s.e+')',i);
  if(s.m)meldSpel('bot');
}
function botSchrijf(i,u,p){
  const k='m'+String(i).padStart(3,'0'),z={u,p,at:nu()};
  spel.m[k]=z;
  set(r('botspel/'+ik+'/m/'+k),z).catch(()=>{});
}
// teller voor het menu: alleen partijen die echt uitgespeeld zijn
async function telPartij(){
  for(let k=0;k<4;k++)try{return await set(r('teller'),(await lees('teller')||0)+1)}
  catch{await new Promise(k=>setTimeout(k,300+Math.random()*900))}
}
async function verrekenBot(){
  const n=net;
  if(n.verwerkt||!spel.end)return;
  n.verwerkt=true;
  const na=await telBot({...n.rec,m:{...spel.m},end:spel.end}).catch(()=>0);
  if(na&&net===n)tekstElo(n,n.rec.s,na);
}
// een botpartij die je hebt laten liggen, telt als opgegeven
async function ruimBot(){
  const s=await lees('botspel/'+ik).catch(()=>null);
  if(!s||s.r)return;
  s.end||={how:'resign',by:ik,win:s.k==='w'?'b':'w'};
  await telBot(s);
}
async function telBot(s){
  await set(r('botspel/'+ik+'/end'),s.end);
  const z=Object.keys(s.m||{}).sort().map(k=>s.m[k].u.slice(0,4)),win=s.end.win;
  if(!/^[wbd]$/.test(win)||z.length<2)return;
  const punt=win==='d'?.5:win===s.k?1:0;
  let na,voor;
  for(let k=0;k<6;k++){
    const a=await scoreVan(ik,s.s);
    if(regelsOud)return;
    voor=elo(a);
    const v=nieuweElo(a,punt,kansVan(voor,s.e),'bot');
    try{await update(r('/'),{['ratings/'+ik+'/'+s.s]:v,['botspel/'+ik+'/r']:true});na=v.e;telPartij();break}
    catch{await new Promise(k=>setTimeout(k,2500))}
  }
  if(!na)return;
  const wit=s.k==='w'?punt:1-punt,ew=s.k==='w'?voor:s.e,ez=s.k==='w'?s.e:voor;
  botUitslag(s.i,voor,1-punt);
  leerVan(z,wit,kansVan(ew,ez));
  return na;
}
async function botUitslag(i,tegen,punt){
  for(let k=0;k<3;k++)try{
    const v=await lees('bots/'+i),e=v?v.e:basis(i);
    return await set(r('bots/'+i),{e:Math.max(1,Math.round(e+16*(punt-kansVan(e,tegen)))),n:(v?v.n:0)+1,at:serverTimestamp()});
  }catch{await new Promise(k=>setTimeout(k,3300))}
}
/* leren: alle bots houden samen bij welke opening meer oplevert dan je op grond van de Elo verwacht */
const sleutel=n=>n.replace(/[.#$\/\[\]]/g,''),STRIK=/Stamford|Alien/;
async function leerVan(z,puntWit,kansWit){
  let beste=null,lang=3;
  for(const [n,l] of BOEK){
    if(STRIK.test(n))continue;
    const a=l.split(' ');let k=0;
    while(k<a.length&&a[k]===z[k])k++;
    if(k>lang){lang=k;beste=n}
  }
  if(!beste)return;
  const wit=Math.min(1,Math.max(0,.5+puntWit-kansWit));
  for(const [c,p] of [['w',wit],['b',1-wit]])try{
    const pad='leer/'+c+'/'+sleutel(beste),v=await lees(pad);
    await set(r(pad),{n:(v?v.n:0)+1,p:Math.round(((v?v.p:0)+p)*1000)/1000,at:serverTimestamp()});
  }catch{}
}
const leerScore=(c,n)=>{const v=(geleerd[c]||{})[sleutel(n)];return v?[(v.p+1)/(v.n+2),v.n]:[.5,0]};
function leerLijn(z,c,i,vast){
  const past=BOEK.filter(([n,l])=>{
    const a=l.split(' ');
    return !STRIK.test(n)&&!(basis(i)>3000&&RISKANT.test(n))&&a.length>z.length&&z.every((x,k)=>x===a[k]);
  });
  const door=past.find(p=>p[0]===vast);
  if(door||!past.length)return door;
  const N=past.reduce((s,p)=>s+leerScore(c,p[0])[1],0);
  // wat goed werkt vaker spelen, maar ook af en toe iets nieuws proberen
  const waarde=p=>{const [g,n]=leerScore(c,p[0]);return g+.25*Math.sqrt(Math.log(N+2)/(n+1))+Math.random()*.12};
  return past.map(p=>[waarde(p),p]).sort((a,b)=>b[0]-a[0])[0][1];
}
/* bots tegen elkaar: speelt zolang iemand het Online-scherm open heeft */
let arena=null;
const arenaMag=()=>ik&&!regelsOud&&!document.hidden&&!zoekt&&hoofd.classList.contains('lobby')&&!net;
const stelling=s=>s.b.join()+s.w+s.c+s.ep;
function nieuweArena(){
  const mag=TEGEN.map((b,i)=>i).filter(i=>TEGEN[i][1]||SF.klaar).sort((a,b)=>botE(a)-botE(b));
  const p=Math.random()*mag.length|0,buur=[p-3,p-2,p-1,p+1,p+2,p+3].filter(x=>mag[x]!==undefined),q=buur[Math.random()*buur.length|0];
  const i=[mag[p],mag[q]];
  arena={i,e:i.map(botE),s:leesFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'),z:[],lijn:[],gezien:{}};
}
async function arenaStap(){
  if(!arena||arena.klaar&&Date.now()-arena.klaar>3000)nieuweArena();
  const a=arena;
  if(a.klaar)return;
  const s=a.s,k=s.w?0:1,i=a.i[k],[,d,n,e]=TEGEN[i];
  const lijn=i>5&&leerLijn(a.z,s.w?'w':'b',i,a.lijn[k]);
  let m;
  if(lijn){a.lijn[k]=lijn[0];const c=lijn[1].split(' ')[a.z.length];m=legal(s).find(m=>uci(m).slice(0,4)===c)}
  if(!m&&d)m=best(s,d,n)[0];
  if(!m){const v=await sfVraag(s,e>0?['UCI_LimitStrength value true','UCI_Elo value '+e,'MultiPV value 1']:['UCI_LimitStrength value false','MultiPV value 1'],'movetime 150');m=v&&zoekZet(s,v.best)}
  if(a!==arena)return;
  if(!m){arena=null;return}
  a.s=make(s,m);
  const u=uci(m),t=a.s;
  a.z.push(u.slice(0,4));
  const w=stelling(t),rest=t.b.filter(p=>p&&p.toLowerCase()!=='k');
  a.gezien[w]=(a.gezien[w]||0)+1;
  let win=null;
  if(!legal(t).length){win=check(t)?t.w?'b':'w':'d'}
  else if(t.h>=100||a.gezien[w]>2||!rest.length||rest.length===1&&'nb'.includes(rest[0].toLowerCase()))win='d';
  else if(a.z.length>=160){
    const v=rest.reduce((x,p)=>x+({p:1,n:3,b:3,r:5,q:9})[p.toLowerCase()]*(isW(p)?1:-1),0);
    win=v>2?'w':v<-2?'b':'d';
  }
  if(win){
    a.klaar=Date.now();telPartij();
    const p=win==='d'?.5:win==='w'?1:0;
    botUitslag(a.i[0],a.e[1],p);botUitslag(a.i[1],a.e[0],1-p);
    leerVan(a.z,p,kansVan(a.e[0],a.e[1]));
  }
}
(async function lus(){
  try{if(arenaMag())await arenaStap()}catch{arena=null}
  setTimeout(lus,arenaMag()?conf.arena||450:1500);
})();
/* meekijken */
function kijkMee(s,wit,nm,el2){
  if(net)sluit(true);
  const [mij,ander]=wit?[s.w,s.b]:[s.b,s.w],wie=u=>nm[u];
  begin(s,{id:null,kijker:true,wit,naam:wie(ander),ander,jij:wie(mij),mijn:()=>' ('+el2[mij]+')',denk:()=>{},
    stand:()=>'You are watching. '+wie(S.w?spel.w:spel.b)+' is to move.',
    slot:()=>{
      const e=spel.end||{},by=wie(e.by),w=e.win==='d'?null:wie(e.win==='w'?spel.w:spel.b);
      if(!legal(S).length)return check(S)?'Checkmate! '+wie(S.w?spel.b:spel.w)+' wins.':'Stalemate. Draw.';
      return e.how==='resign'?by+' resigned. '+w+' wins.':e.how==='time'?by+' is out of time. '+w+' wins.':e.how==='abort'?'The game was called off.':'The game is a draw.';
    },
    knoppen:()=>[['Back to online',()=>sluit()]]},wie(ander)+' ('+el2[ander]+')');
}
async function bekijk(u){
  if(hervat)throw mens('Finish your own game first.');
  await stopZoeken();
  const p=speelt[u];
  if(!p)throw mens('That game is over.');
  const bot=p==='bot',pad=bot?'botspel/'+u:'games/'+p,x=await lees(pad);
  if(!x||!x.t||net&&!over)throw mens('That game is over.');
  const s=bot?alsSpel(x,u):x,ander=s.w===u?s.b:s.w;
  const nm={[u]:await naamVan(u),[ander]:bot?TEGEN[x.i][0]:await naamVan(ander)};
  const srt=soortVan(s.t),es={[u]:elo(await scoreVan(u,srt)),[ander]:bot?x.e:elo(await scoreVan(ander,srt))};
  kijkMee(s,s.w===u,nm,es);
  const n=net,at=x.at;
  stopSpel=onValue(r(pad),y=>{
    const v=y.val();
    if(net!==n||!v||over)return;
    // je vriend is al aan een nieuwe botpartij begonnen
    if(v.at!==at)return einde('This game is over.');
    spel=bot?alsSpel(v,u):v;bijwerken();
  },()=>{if(net===n&&!over)einde('You can no longer watch this game.')});
}
function chatFout(t){const m=$('chat').querySelector('.netmeld');if(m)m.textContent=t}
function tekenChat(){
  if(!net||net.kijker)return $('chat').replaceChildren();
  const vak=$('chat'),mag=!!mijnVriend(),stand=[net.id,mag,stilte].join();
  if(vak.dataset.stand!==stand){
    vak.dataset.stand=stand;
    const kop=el('div','','kopje'),log=el('div','','log'),m=el('p','','netmeld'),snel=el('div','','snel');
    log.setAttribute('role','log');log.tabIndex=0;log.setAttribute('aria-label','Messages');m.setAttribute('role','status');
    kop.append(el('b','Chat'),knop(stilte?'Show messages':'Mute',async()=>{stilte=!stilte;tekenChat()}));
    SNEL.forEach((t,q)=>snel.append(knop(t,()=>zeg({q}))));
    const deel=[kop,log,m,snel];
    if(mag){
      const f=el('form'),i=el('input'),b=el('button','Send');
      i.maxLength=120;i.placeholder='Message '+net.naam;i.setAttribute('aria-label','Your message');i.autocomplete='off';
      f.append(i,b);
      f.onsubmit=e=>{e.preventDefault();const x=i.value.trim();i.value='';m.textContent='';if(x)zeg({x})};
      deel.push(f);
    }else{
      const n=net;
      deel.push(knop('Add '+net.naam+' as a friend to type messages',async()=>{
        try{await voegToe(n.naam);chatFout('Friend request sent. You can type once '+n.naam+' accepts it.')}catch(e){chatFout(fout(e))}
      }));
    }
    vak.replaceChildren(...deel);
  }
  const log=vak.querySelector('.log');
  log.replaceChildren(...(stilte?[el('p','Messages are hidden.')]:Object.keys(chat).sort().map(k=>{
    const b=chat[k],p=el('p'),w=el('b',(b.p===ik?'You':net.naam)+': ');
    p.append(w,b.x!==undefined?(b.p==='bot'?b.x:String(b.x).slice(0,120)):SNEL[b.q]||'');
    return p;
  })));
  log.scrollTop=log.scrollHeight;
}
const zetten=()=>Object.keys(spel.m||{}).sort().map(k=>spel.m[k]);
function rekenTijd(){
  const [start,bonus]=spel.t.split(',').map(x=>x*1000),t=[start,start],z=zetten();
  z.forEach((m,i)=>{const k=i%2?0:1;if(i)t[k]-=m.at-z[i-1].at;t[k]+=bonus});
  if(z.length&&!over)t[z.length%2?0:1]-=Math.max(0,nu()-z.at(-1).at);
  return t;
}
async function open(g){
  const s=await lees('games/'+g);
  if(!s)throw mens('That game is gone.');
  const wit=s.w===ik,ander=wit?s.b:s.w,nm=await naamVan(ander),srt=soortVan(s.t),elos=[elo(await scoreVan(ik,srt)),elo(await scoreVan(ander,srt))];
  if(net)sluit(true);
  begin(s,{id:g,naam:nm,ander,elo:elos,mijn:()=>' ('+net.elo[0]+')',denk:()=>{},knoppen:()=>[['Back to online',()=>sluit()]]},nm+' ('+elos[1]+')');
  try{localStorage.setItem('netSpel',g)}catch{}
  stopSpel=onValue(r('games/'+g),x=>{if(x.exists()&&net){spel=x.val();net.id=g;bijwerken()}},()=>{});
  stopChat=onValue(r('chats/'+g),x=>{if(net&&net.id===g){Object.assign(chat,x.val());tekenChat()}},()=>{});
  spel.id=g;net.id=g;tekenChat();
  if(!over)meldSpel(g);
}
function begin(s,extra,titel,lv){
  if(net)sluit(true);
  hervat=null;bericht='';
  clearTimeout(timer);
  oud={S,me,hist,last,tijd,over,rated,zelf:$('zelf').checked,keuze:['tempo','lv','mij','opn'].map(id=>[id,$(id).value])};
  S=leesFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  me=extra.kijker?extra.wit:s.w===ik;hist=[];last=hint=pending=pre=over=les=vraag=kijk=plan=null;sel=preVan=-1;busy=rated=false;
  $('zelf').checked=true;$('tempo').value=s.t;$('mij').value=$('opn').value='';
  if(lv!==undefined)$('lv').value=lv;
  spel=s;menu=false;
  chat={};stilte=false;
  net={tijden:rekenTijd,stuur,gevlagd,vraagWeg,sluit,geefOp,remise,klaar,...extra};
  $('wie').textContent=titel;$('jij').textContent=extra.jij||'You';
  hoofd.classList.remove('start','lobby');hoofd.classList.add('alleen','online');
  scrollTo(0,0);
  tijd=rekenTijd();
  tekenChat();
  bijwerken();
  turn();
}
function bijwerken(){
  const z=zetten();
  while(hist.length<z.length&&!over){
    const i=hist.length,m=zoekZet(S,z[i].u);
    // alleen geldige zetten van de speler die aan de beurt is
    if(!m||z[i].p!==(i%2?spel.b:spel.w))break;
    play(m,true);
  }
  if(spel.end&&!over&&net.kijker)return einde(net.slot());
  if(spel.end&&!over){
    const {how,by}=spel.end;
    einde(how==='resign'?(by===ik?'You resigned.':net.naam+' resigned. You win!'):how==='draw'?'Draw by agreement.':how==='abort'?'The game was called off.':by===ik?'Your time is up. '+net.naam+' wins.':net.naam+' is out of time. You win!');
  }
  if(spel.end)return verreken();
  if(!net.kijker&&!over&&spel.draw&&spel.draw!==ik&&net.draw!==spel.draw+z.length){
    net.draw=spel.draw+z.length;
    say(net.naam+' offers a draw.',[['Accept draw',()=>set(r('games/'+net.id+'/end'),{how:'draw',by:ik,win:'d'}).catch(()=>{})],['Keep playing',()=>{remove(r('games/'+net.id+'/draw')).catch(()=>{});S.w===me?wachtTekst():0}]],true);
  }
}
function einde(tekst){
  clearTimeout(timer);busy=false;over=tekst;pre=null;preVan=-1;
  if(net.bot)botZegt((spel.end.win==='d'?GELIJK:spel.end.win===anderKant('bot')?VERLIEST:WINT)[0],true);
  try{localStorage.removeItem('netSpel')}catch{}
  draw();say(over,net.knoppen());
}
function stuur(u,i){
  if(net.kijker)return;
  if(net.bot)return botSchrijf(i,u,ik);
  const g=net.id;
  set(r('games/'+g+'/m/m'+String(i).padStart(3,'0')),{u,p:ik,at:serverTimestamp()}).catch(()=>{
    // niet aangekomen of geweigerd: stand van de server overnemen
    if(net&&net.id===g&&!over)open(g).catch(()=>{});
  });
}
function gevlagd(ikzelf){
  if(net.kijker)return;
  const by=ikzelf?ik:spel.w===ik?spel.b:spel.w;
  if(net.bot)return uitBot('time',by,anderKant(by));
  set(r('games/'+net.id+'/end'),{how:'time',by,win:anderKant(by)}).catch(()=>{});
}
const geefOp=async()=>net.bot?uitBot(hist.length<2?'abort':'resign',ik,hist.length<2?'n':anderKant(ik)):set(r('games/'+net.id+'/end'),{how:hist.length<2?'abort':'resign',by:ik,win:hist.length<2?'n':anderKant(ik)});
// mat of remise op het bord: vastleggen, zodat de Elo klopt
function klaar(mat){
  if(net.kijker||spel.end)return;
  const by=S.w?spel.w:spel.b;
  if(net.bot){
    spel.end={how:mat?'mate':'stale',by,win:mat?anderKant(by):'d'};
    setTimeout(()=>{if(net&&net.bot)verreken()},50);
    return botZegt((!mat?GELIJK:by==='bot'?VERLIEST:WINT)[Math.random()*(!mat?1:2)|0],true);
  }
  setTimeout(()=>{if(net&&!spel.end)set(r('games/'+net.id+'/end'),{how:mat?'mate':'stale',by,win:mat?anderKant(by):'d'}).catch(()=>{})},50);
}
async function remise(){
  if(net.bot){
    // de bot neemt remise aan als hij er niet beter voor staat
    const v=best(S,2,0)[1]*(S.w===me?-1:1);
    if(hist.length>=16&&v<30){botZegt(JA[0],true);return uitBot('draw','bot','d')}
    return botZegt(NEE[0],true);
  }
await set(r('games/'+net.id+'/draw'),ik);$('coach').textContent='You offered a draw.'}
function vraagWeg(){
  if(net.kijker)return sluit();
  const kort=hist.length<2;
  say(kort?'Call off this game?':'Resign this game?',[[kort?'Yes, call it off':'Yes, resign',()=>geefOp().catch(()=>{})],['Keep playing',()=>{if(S.w===me)wachtTekst();else $('coach').textContent='Waiting for '+net.naam+'…'}]],true);
}
function sluit(stil){
  if(stopSpel)stopSpel();
  if(stopChat)stopChat();
  if(net&&net.id&&!net.kijker&&spel&&spel.end&&Object.keys(chat).length)remove(r('chats/'+net.id)).catch(()=>{});
  if(net&&!net.kijker)meldSpel(null);
  $('jij').textContent='You';
  stopSpel=stopChat=null;vergeet();
  clearTimeout(timer);busy=false;
  net=null;spel=null;menu=true;tekenChat();$('chat').dataset.stand='';
  if(oud){({S,me,hist,last,tijd,over,rated}=oud);$('zelf').checked=oud.zelf;for(const [id,v] of oud.keuze)$(id).value=v;oud=null}
  hint=pre=vraag=kijk=les=null;sel=preVan=-1;
  hoofd.classList.remove('online');hoofd.classList.toggle('alleen',$('zelf').checked);
  toonTegen();
  if(!stil)lobby();
}

/* scherm */
function lobby(){
  menu=true;
  hoofd.classList.remove('start');hoofd.classList.add('lobby');
  draw();teken();scrollTo(0,0);
}
function rij(tekst,knoppen,stip){
  const d=el('div','','netrij'),n=el('span',tekst);
  if(stip!==undefined){const s=el('i','',stip?'aan':'');s.setAttribute('role','img');s.setAttribute('aria-label',stip?'online':'offline');n.prepend(s)}
  d.append(n,...knoppen);
  return d;
}
function veld(label,type,extra){
  const l=el('label',label),i=el('input');
  i.type=type;Object.assign(i,extra);
  if(type!=='password'){l.append(i);return [l,i]}
  // oogje om het wachtwoord te laten zien
  const vak=el('span','','wwvak'),oog=el('button');
  oog.type='button';
  const zet=aan=>{
    i.type=aan?'text':'password';
    oog.setAttribute('aria-label',aan?'Hide password':'Show password');oog.title=aan?'Hide password':'Show password';
    oog.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12q10-15 20 0q-10 15-20 0z"/><circle cx="12" cy="12" r="3"/>'+(aan?'<path d="M4 20L20 4"/>':'')+'</svg>';
  };
  zet(false);
  i.autocapitalize='none';i.spellcheck=false;
  oog.onclick=e=>{e.preventDefault();zet(i.type==='password');i.focus()};
  vak.append(i,oog);l.append(vak);
  return [l,i];
}
function teken(){
  const n=Object.keys(uitnodigingen).length,a=Object.keys(aanvragen).length;
  $('m5t').textContent=n?namen[Object.keys(uitnodigingen)[0]]+' invites you to play!':a?'You have a new friend request.':ik?'Signed in as '+naam+'. Play friends or find an opponent.':'Sign in and play against your friends or a random opponent.';
  if(!hoofd.classList.contains('lobby'))return;
  const vak=$('online'),houd=document.activeElement&&vak.contains(document.activeElement)&&document.activeElement.tagName==='INPUT'?document.activeElement:null;
  // niet opnieuw opbouwen terwijl iemand typt; de melding wel bijwerken
  if(houd&&houd.value&&!teken.dwing){const m=vak.querySelector('.netmeld');if(m)m.textContent=bericht;return}
  // pas een formulier tonen als bekend is of je al ingelogd bent, en het daarna laten staan
  if(!bekend)return vak.replaceChildren(el('p','Connecting…'));
  const vorm=vak.querySelector('form.account');
  if(!ik&&vorm&&vorm.dataset.maak===String(maak)){vorm.querySelector('.netmeld').textContent=bericht;return}
  const m=el('p',bericht,'netmeld');m.setAttribute('role','status');
  if(!ik){
    const f=el('form','','account'),[l1,naamVeld]=veld('Name','text',{autocomplete:'username',maxLength:16,required:true,autocapitalize:'none',spellcheck:false}),[l2,ww]=veld('Password','password',{autocomplete:maak?'new-password':'current-password',minLength:6,required:true}),b=el('button',maak?'Create account':'Sign in','door');
    f.dataset.maak=maak;
    f.append(el('h2',maak?'Create your account':'Sign in to play online'),l1,l2);
    if(maak)f.append(el('p','Pick a nickname, not your real name. Other players can see it. Write your password down: it cannot be recovered. We do not ask for an email address.'));
    f.append(b,m);
    f.onsubmit=async e=>{
      e.preventDefault();b.disabled=true;
      try{await inloggen(naamVeld.value,ww.value,maak);teken.dwing=true;teken();teken.dwing=false}catch(x){m.textContent=bericht=fout(x)}
      b.disabled=false;
    };
    const wissel=el('button',maak?'I already have an account':'Create an account');
    wissel.onclick=()=>{maak=!maak;bericht='';teken.dwing=true;teken();teken.dwing=false};
    return vak.replaceChildren(f,wissel);
  }
  const deel=[rij('Signed in as '+naam,[knop('Sign out',uitloggen)]),el('p',regelsOud?'Elo, chat and watching are almost ready. The owner still has to update the database rules.':'Your online Elo: '+['rapid','blitz','bullet'].map(s=>s+' '+elo(scores[s])).join(', ')+'.'),m];
  if(hervat)deel.push(knop('Return to your game',async()=>hervat.bot?startBot(hervat.bot):open(hervat),'door'));
  for(const u of Object.keys(uitnodigingen))deel.push(rij(namen[u]+' invites you: '+(TEMPO[uitnodigingen[u].t]||'game'),[knop('Play',()=>accepteer(u),'geel'),knop('Decline',()=>weiger(u))]));
  const lt=el('label','Time '),t=el('select');
  for(const [v,x] of Object.entries(TEMPO))t.add(new Option(x,v));
  t.value=netTempo;t.disabled=!!zoekt;t.onchange=()=>{netTempo=t.value};
  lt.append(t);
  deel.push(el('h2','Play'),lt,zoekt?rij('Looking for an opponent…',[knop('Stop',()=>stopZoeken())]):knop('Find an opponent',zoek,'door'));
  deel.push(el('h2','Friends'));
  for(const u of Object.keys(aanvragen))deel.push(rij(namen[u]+' wants to be friends',[knop('Accept',()=>neemAan(u),'geel'),knop('Decline',()=>wijsAf(u))]));
  const lijst=Object.keys(vrienden).filter(u=>namen[u]).sort((x,y)=>!!online[y]-!!online[x]||namen[x].localeCompare(namen[y]));
  for(const u of lijst)deel.push(rij(namen[u]+(speelt[u]?' (playing)':''),[...(speelt[u]?[knop('Watch',()=>bekijk(u),'geel')]:[]),gevraagd[u]?knop('Cancel invite',()=>trekIn(u)):knop('Invite',()=>nodigUit(u),online[u]&&!speelt[u]?'geel':''),knop('Remove',()=>ontvriend(u))],!!online[u]));
  if(!lijst.length)deel.push(el('p','No friends yet. Add someone by their Zetje name.'));
  const f=el('form','','netvoeg'),[l,i]=veld('Friend\'s name','text',{maxLength:16,autocapitalize:'none',spellcheck:false,autocomplete:'off'}),b=el('button','Add friend');
  f.append(l,b);
  f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{const n=i.value;i.value='';await voegToe(n)}catch(x){melding(fout(x))}b.disabled=false};
  deel.push(f);
  const d=el('details'),[lw,w]=veld('Password','password',{autocomplete:'current-password'});
  d.append(el('summary','Delete my account'),el('p','This removes your name, friends and sign-in for good.'),lw,knop('Delete account',()=>wegAccount(w.value)));
  deel.push(d);
  vak.replaceChildren(...deel);
}
window.ZNET={lobby,stop:()=>{stopZoeken();bericht=''}};
