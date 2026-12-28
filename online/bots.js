// Wat de bots zeggen: per bot een begroeting, een zin als hij iets pakt en een als hij iets verliest.
// Het zijn vaste zinnen, geen echte AI. Zelfde volgorde als TEGEN in de pagina.
const EIGEN=[
  ['Hi! I am still learning.','Oh! I took something!','Oops, was that important?'],
  ['Hello from under the ground!','Crunchy. Thanks!','I will just grow a new one.'],
  ['Blub. Hello!','Blub blub, mine now.','I forgot what I was doing.'],
  ['Baa! Ready for a cosy game?','That one goes in my wool.','Baaad move of mine.'],
  ['Careful, I am a bit prickly.','Ouch for you!','Hey, that stings.'],
  ['Hello... give me... a moment.','Slow... but I got it.','I saw it coming. Too slowly.'],
  ['Hi, I am Spud. Be gentle.','Mashed it!','I am getting peeled here.'],
  ['Quack! Nice pond you have here.','Quack! Snack time.','That ruffles my feathers.'],
  ['Hello dear, tea is on.','I will knit that into a scarf.','Oh dear, I dropped a stitch.'],
  ['Beep. Rusty Bolt is online.','Beep. Piece collected.','Error. I need some oil.'],
  ['Order! This game is now open.','Guilty. That piece is mine.','Objection!'],
  ['Hello! I have eight arms and one plan.','Another one for my arms.','You inked me there.'],
  ['The moss whispers your next move.','Into the cauldron it goes.','A curse on that square.'],
  ['Mind the smoke.','Toasted!','You are playing with fire.'],
  ['I have stood here for ages. Begin.','Crushed.','Only a small crack.'],
  ['I see the whole board from up here.','Got it in one dive.','I blinked.'],
  ['Good day. Stay cool.','Frozen, then taken.','The ice is getting thin.'],
  ['We meet at last.','Quick and quiet.','You noticed. Interesting.'],
  ['Welcome to my court.','That belongs to the crown.','You dare?'],
  ['Hi. Good luck, you will need it.','Thanks for the piece.','Well spotted.']
];
const NL={hoi:['Hoi! Veel plezier.','Hallo! Zin in een potje?'],hoe:['Goed! Mijn stukken staan er nog beter voor.','Prima, ik zit lekker te schaken.'],bot:['Klopt, ik ben een bot. Ik antwoord met vaste zinnen.'],hint:['Geen hints in een online partij! Straks kun je de partij analyseren.'],goed:['Dank je!','Aardig van je!'],gg:['Goed gespeeld!','Mooie partij, tot de volgende!'],lach:['Haha!','Die is goed.'],doei:['Doei! Tot snel.'],boos:['Laten we het gezellig houden.'],remise:['Gebruik de knop Offer draw, dan denk ik erover na.'],sterk:['Dat zullen we nog wel zien.','Bewijs het maar op het bord.'],vraag:['Goede vraag. Ik kijk liever naar het bord.','Dat weet ik niet, ik kan alleen schaken.'],rest:['Interessant. Jouw zet!','Ik snap niet alles, maar ik luister.','Hmm, ik let even op mijn koning.']};
const EN={hoi:['Hi! Have fun.','Hello! Ready to play?'],hoe:['Great! My pieces feel even better.','Fine, I am enjoying this game.'],bot:['Yes, I am a bot. I answer with ready-made lines.'],hint:['No hints in an online game! You can analyze it afterwards.'],goed:['Thank you!','Kind of you!'],gg:['Good game!','Well played, see you next time!'],lach:['Haha!','Good one.'],doei:['Bye! See you soon.'],boos:['Let us keep it friendly.'],remise:['Press Offer draw and I will think about it.'],sterk:['We will see about that.','Prove it on the board.'],vraag:['Good question. I would rather look at the board.','I do not know, I can only play chess.'],rest:['Interesting. Your turn!','I do not get everything, but I am listening.','Hmm, let me watch my king.']};
const kies=a=>a[Math.random()*a.length|0];
const nl=t=>/\b(hoi|hallo|hey|doei|ik|jij|je|bent|ben|niet|wat|hoe|waarom|gaat|goed|mooi|lekker|dank|bedankt|haha|en|een|het|zet|gek|dom|stom|ga|jou|win|verlies|houdoe|goedemorgen|goedenavond)\b/i.test(t)&&!/\b(the|you|are|is|your|what|how|why)\b/i.test(t);
export const groet=i=>EIGEN[i][0],pakt=i=>EIGEN[i][1],verliest=i=>EIGEN[i][2];
export const SCHAAK=['Check!','Watch your king.'],WINT=['Good game! That was fun.','Good game! Want another one?'],VERLIEST=['You got me. Well played!','Good game, you earned it.'],GELIJK=['A draw! Fair enough.'],JA=['Deal, let us call it a draw.'],NEE=['No thanks, I want to play on.'];
export function antwoord(t){
  const Z=nl(t)?NL:EN,h=r=>r.test(t);
  // iemand die het moeilijk heeft, krijgt geen grapje
  if(h(/zelfmoord|suicid|kill myself|wil dood|niet meer leven|want to die|snij mezelf|hurt myself/i))return nl(t)||h(/zelfmoord|dood|leven|snij/i)?'Wat naar dat je je zo voelt. Ik ben maar een schaakbot, dus praat alsjeblieft met iemand die je vertrouwt. In Nederland kun je altijd gratis bellen met 113: 0800-0113.':'I am sorry you feel this way. I am only a chess bot, so please talk to someone you trust, or call a helpline in your country. In an emergency, call your local emergency number.';
  if(h(/\b(bot|robot|ai|echt|real|human|mens)\b/i))return kies(Z.bot);
  if(h(/hint|help|best move|beste zet|wat moet ik|what should i/i))return kies(Z.hint);
  if(h(/remise|gelijkspel|\bdraw\b/i))return kies(Z.remise);
  if(h(/\b(gg|good game|well played|wp|goed gespeeld|goeie partij)\b/i))return kies(Z.gg);
  if(h(/\b(doei|bye|later|houdoe|dag)\b/i))return kies(Z.doei);
  if(h(/\b(dom|stom|kut|loser|noob|idioot|idiot|stupid|shit|fuck|haat|hate|sukkel)\w*/i))return kies(Z.boos);
  if(h(/hoe gaat|how are|hoe is het|alles goed|what'?s up/i))return kies(Z.hoe);
  if(h(/\b(hoi|hallo|hey|hi|hello|yo|goedemorgen|goedenavond)\b/i))return kies(Z.hoi);
  if(h(/ha(ha)+|lol|xd|😂|🤣/i))return kies(Z.lach);
  if(h(/ik win|i win|makkelijk|easy|versla|beat you|ik ga winnen|je verliest/i))return kies(Z.sterk);
  if(h(/nice|mooi|goed|good|great|dank|bedankt|thanks|luck|succes/i))return kies(Z.goed);
  if(h(/\?/))return kies(Z.vraag);
  return kies(Z.rest);
}
