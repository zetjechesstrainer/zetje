import {initializeApp} from 'firebase/app';
import {initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,connectAuthEmulator,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,onAuthStateChanged,EmailAuthProvider,reauthenticateWithCredential,deleteUser} from 'firebase/auth';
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
let ik=null,naam='',offset=0,uit=[],vrienden={},aanvragen={},uitnodigingen={},namen={},online={},gevraagd={},zoekt=null,bericht='',netTempo='600,0',maak=false,bezigAccount=false,bekend=false;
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
  ik=user&&user.uid;vrienden={};aanvragen={};uitnodigingen={};online={};gevraagd={};zoekt=null;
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
  }));
  const volg={};
  luister('friends/'+ik,async v=>{
    vrienden=v||{};
    for(const u of Object.keys(vrienden)){
      await naamVan(u);
      if(!volg[u]){volg[u]=1;luister('status/'+u,s=>{online[u]=!!s;teken()})}
    }
    teken();
  });
  luister('requests/'+ik,async v=>{aanvragen=v||{};await Promise.all(Object.keys(aanvragen).map(naamVan));teken()});
  luister('invites/'+ik,async v=>{
    uitnodigingen=Object.fromEntries(Object.entries(v||{}).filter(([,i])=>nu()-i.at<6e5));
    await Promise.all(Object.keys(uitnodigingen).map(naamVan));teken();
  });
  // iemand nam mijn uitnodiging aan of vond mij in de wachtrij
  luister('match/'+ik,async g=>{
    if(!g)return;
    await remove(r('match/'+ik)).catch(()=>{});
    if(net&&!over)return;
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
  weg['status/'+ik]=null;weg['users/'+ik]=null;weg['names/'+naam.toLowerCase()]=null;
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
  const t=zoekt;zoekt=null;
  if(!t)return;
  await onDisconnect(r('queue/'+t)).cancel().catch(()=>{});
  if(!al)await remove(r('queue/'+t)).catch(()=>{});
  teken();
}

/* de partij */
let spel=null,stopSpel=null,oud=null;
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
  const wit=s.w===ik,ander=wit?s.b:s.w,nm=await naamVan(ander);
  if(net)sluit(true);
  hervat=null;bericht='';try{localStorage.setItem('netSpel',g)}catch{}
  clearTimeout(timer);
  oud={S,me,hist,last,tijd,over,rated,zelf:$('zelf').checked,tempo:$('tempo').value};
  S=leesFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  me=wit;hist=[];last=hint=pending=pre=over=les=vraag=kijk=null;sel=preVan=-1;busy=rated=false;
  $('zelf').checked=true;$('tempo').value=s.t;
  spel=s;menu=false;
  net={naam:nm,tijden:rekenTijd,stuur,gevlagd,vraagWeg,sluit,geefOp,remise,knoppen:()=>[['Back to online',()=>sluit()]]};
  $('wie').textContent=nm;
  hoofd.classList.remove('start','lobby');hoofd.classList.add('alleen','online');
  scrollTo(0,0);
  tijd=rekenTijd();
  bijwerken();
  turn();
  stopSpel=onValue(r('games/'+g),x=>{if(x.exists()&&net){spel=x.val();bijwerken()}},()=>{});
  spel.id=g;net.id=g;
}
function bijwerken(){
  const z=zetten();
  while(hist.length<z.length&&!over){
    const i=hist.length,m=zoekZet(S,z[i].u);
    // alleen geldige zetten van de speler die aan de beurt is
    if(!m||z[i].p!==(i%2?spel.b:spel.w))break;
    play(m,true);
  }
  if(spel.end&&!over){
    const {how,by}=spel.end;
    einde(how==='resign'?(by===ik?'You resigned.':net.naam+' resigned. You win!'):how==='draw'?'Draw by agreement.':how==='abort'?'The game was called off.':by===ik?'Your time is up. '+net.naam+' wins.':net.naam+' is out of time. You win!');
  }else if(!over&&spel.draw&&spel.draw!==ik&&net.draw!==spel.draw+z.length){
    net.draw=spel.draw+z.length;
    say(net.naam+' offers a draw.',[['Accept draw',()=>set(r('games/'+net.id+'/end'),{how:'draw',by:ik}).catch(()=>{})],['Keep playing',()=>{remove(r('games/'+net.id+'/draw')).catch(()=>{});S.w===me?wachtTekst():0}]],true);
  }
}
function einde(tekst){
  clearTimeout(timer);busy=false;over=tekst;pre=null;preVan=-1;
  try{localStorage.removeItem('netSpel')}catch{}
  draw();say(over,net.knoppen());
}
function stuur(u,i){
  const g=net.id;
  set(r('games/'+g+'/m/m'+String(i).padStart(3,'0')),{u,p:ik,at:serverTimestamp()}).catch(()=>{
    // niet aangekomen of geweigerd: stand van de server overnemen
    if(net&&net.id===g&&!over)open(g).catch(()=>{});
  });
}
function gevlagd(ikzelf){
  const by=ikzelf?ik:spel.w===ik?spel.b:spel.w;
  set(r('games/'+net.id+'/end'),{how:'time',by}).catch(()=>{});
}
const geefOp=()=>set(r('games/'+net.id+'/end'),{how:hist.length<2?'abort':'resign',by:ik});
async function remise(){await set(r('games/'+net.id+'/draw'),ik);$('coach').textContent='You offered a draw.'}
function vraagWeg(){
  const kort=hist.length<2;
  say(kort?'Call off this game?':'Resign this game?',[[kort?'Yes, call it off':'Yes, resign',()=>geefOp().catch(()=>{})],['Keep playing',()=>{if(S.w===me)wachtTekst();else $('coach').textContent='Waiting for '+net.naam+'…'}]],true);
}
function sluit(stil){
  if(stopSpel)stopSpel();
  stopSpel=null;vergeet();
  clearTimeout(timer);busy=false;
  net=null;spel=null;menu=true;
  if(oud){({S,me,hist,last,tijd,over,rated}=oud);$('zelf').checked=oud.zelf;$('tempo').value=oud.tempo;oud=null}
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
  i.type=type;Object.assign(i,extra);l.append(i);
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
  const deel=[rij('Signed in as '+naam,[knop('Sign out',uitloggen)]),m];
  if(hervat)deel.push(knop('Return to your game',()=>open(hervat),'door'));
  for(const u of Object.keys(uitnodigingen))deel.push(rij(namen[u]+' invites you: '+(TEMPO[uitnodigingen[u].t]||'game'),[knop('Play',()=>accepteer(u),'geel'),knop('Decline',()=>weiger(u))]));
  const lt=el('label','Time '),t=el('select');
  for(const [v,x] of Object.entries(TEMPO))t.add(new Option(x,v));
  t.value=netTempo;t.disabled=!!zoekt;t.onchange=()=>{netTempo=t.value};
  lt.append(t);
  deel.push(el('h2','Play'),lt,zoekt?rij('Looking for an opponent…',[knop('Stop',()=>stopZoeken())]):knop('Find an opponent',zoek,'door'));
  deel.push(el('h2','Friends'));
  for(const u of Object.keys(aanvragen))deel.push(rij(namen[u]+' wants to be friends',[knop('Accept',()=>neemAan(u),'geel'),knop('Decline',()=>wijsAf(u))]));
  const lijst=Object.keys(vrienden).filter(u=>namen[u]).sort((x,y)=>!!online[y]-!!online[x]||namen[x].localeCompare(namen[y]));
  for(const u of lijst)deel.push(rij(namen[u],[gevraagd[u]?knop('Cancel invite',()=>trekIn(u)):knop('Invite',()=>nodigUit(u),online[u]?'geel':''),knop('Remove',()=>ontvriend(u))],!!online[u]));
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
