const CARD_BACK_IMAGE="card-back.webp"; // ใส่ URL/Path รูปอื่นแทนได้
const CUSTOM_BGM_URL=""; // ใส่ไฟล์ .mp3 ของคุณได้
const $=id=>document.getElementById(id);
let deck=[],drawn=[],isFlipping=false,timers=[];
const later=(f,ms)=>timers.push(setTimeout(f,ms));
document.querySelectorAll('.back').forEach(b=>{const i=new Image();i.alt='';i.onerror=()=>i.remove();i.src=CARD_BACK_IMAGE;b.append(i)});
for(let i=0;i<24;i++){const s=document.createElement('span');s.className='snow';s.textContent=i%4?'•':'❄';s.style.cssText=`left:${Math.random()*97}%;animation-duration:${8+Math.random()*9}s;animation-delay:-${Math.random()*15}s`;document.body.append(s)}
for(const select of [$('localPacks'),$('roomPacks')]){
  for(const count of games.ranks.deckCounts){
    select.add(new Option(count+' สำรับ · '+count*games.ranks.cards.length+' ใบ',count));
  }
}
let mode='party', pack=games.party.cards;
const gamesRow=document.querySelector('#home .games');
const baseGameButtons=[...gamesRow.querySelectorAll('[data-game]')];
let loopSetWidth=0,looping=false,clickTimer;
function selectGame(btn,smooth=true){
  mode=btn.dataset.game;
  $('localPacks').parentElement.hidden=true;
  const canLocal=!!(games[mode].cards||games[mode].local);
  $('start').hidden=!canLocal;
  $('screenHost').classList.toggle('main',!canLocal);
  if(games[mode].cards)pack=games[mode].cards;
  $('title').textContent=btn.querySelector('strong').textContent;
  gamesRow.querySelectorAll('[data-game]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.game===mode)));
  if(!smooth)return;
  if(!loopSetWidth)measureLoop();
  let target=btn;
  if(loopSetWidth>0){
    const idx=[...gamesRow.children].indexOf(btn);
    const n=baseGameButtons.length;
    if(idx<n){
      looping=true;
      gamesRow.scrollLeft+=loopSetWidth;
      target=baseGameButtons[idx];
    }else if(idx>=n*2){
      looping=true;
      gamesRow.scrollLeft-=loopSetWidth;
      target=baseGameButtons[idx-n*2];
    }
  }
  clearTimeout(clickTimer);
  looping=true;
  const center=target.offsetLeft-(gamesRow.clientWidth-target.offsetWidth)/2;
  gamesRow.scrollTo({left:center,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  clickTimer=setTimeout(()=>{looping=false},420);
}
const makeClone=btn=>{
  const copy=btn.cloneNode(true);
  copy.dataset.clone='true';
  copy.tabIndex=-1;
  return copy;
};
gamesRow.prepend(...baseGameButtons.map(makeClone));
gamesRow.append(...baseGameButtons.map(makeClone));
gamesRow.querySelectorAll('[data-game]').forEach(btn=>btn.onclick=()=>selectGame(btn,true));
function measureLoop(){
  const first=baseGameButtons[0], after=gamesRow.children[baseGameButtons.length*2];
  loopSetWidth=first&&after?after.getBoundingClientRect().left-first.getBoundingClientRect().left:0;
}
function centerLoop(){
  measureLoop();
  if(loopSetWidth>0)gamesRow.scrollLeft=loopSetWidth;
}
gamesRow.addEventListener('scroll',()=>{
  if(looping)return;
  if(!loopSetWidth)measureLoop();
  if(!loopSetWidth)return;
  const x=gamesRow.scrollLeft;
  if(x<loopSetWidth*0.25 || x>loopSetWidth*1.75){
    looping=true;
    gamesRow.scrollLeft=x<loopSetWidth*0.25?x+loopSetWidth:x-loopSetWidth;
    requestAnimationFrame(()=>{looping=false});
  }
},{passive:true});
addEventListener('resize',measureLoop);
requestAnimationFrame(centerLoop);
function show(id){window.scrollTo(0,0);['home','game','end','golfLocal'].forEach(x=>{const n=$(x);if(n)n.hidden=x!==id})}
function ui(){$('count').textContent=`เหลือ ${deck.length} / ${pack.length} ใบ`;$('draw').disabled=isFlipping;$('draw').textContent=!deck.length?'ดูสรุปผล':drawn.length?'จั่วใบต่อไป':'จั่วใบแรก'}
function shuffleCards(){
  const wrap=$('wrap'), drawButton=$('draw');
  wrap.querySelectorAll('.spark,.shuffle').forEach(el=>el.remove());
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || !wrap.animate)return;
  const layer=document.createElement('div');
  layer.className='shuffle';
  layer.setAttribute('aria-hidden','true');
  wrap.append(layer);
  wrap.classList.add('mixing');
  isFlipping=true;
  ui();
  drawButton.textContent='กำลังสับไพ่…';
  const back=wrap.querySelector('.face .back');
  animateShuffle(layer,back,mode==='ranks');
  later(()=>{
    layer.remove();
    wrap.classList.remove('mixing');
    isFlipping=false;
    ui();
  },1850);
}
const shuffleStyles=['riffle','fan','cascade','cut','spiral'];
let shuffleIndex=Math.floor(Math.random()*shuffleStyles.length);
function animateShuffle(layer,back,variety=false,duration=1850){
  const style=variety?shuffleStyles[shuffleIndex++%shuffleStyles.length]:'riffle';
  const quick=duration<1000;
  const count=quick?8:14;
  const pose=(offset,x,y,size,angle,tilt=0)=>({
    offset, transform:`perspective(900px) translate(${x}%,${y}%) scale(${size}) rotateZ(${angle}deg) rotateY(${tilt}deg)`,
    easing:'cubic-bezier(.22,.72,.3,1)'
  });
  for(let i=0;i<count;i++){
    const card=back.cloneNode(true), side=i%2?1:-1, depth=1-i/(count-1);
    card.hidden=false;
    const spread=1-2*depth;
    const angle=spread*Math.PI;
    const start=pose(0,0,0,1,0),end=pose(1,0,0,1,0);
    const lift=.14+.14*(1-depth);
    const land=.65+.16*(1-depth);
    const split=t=>pose(t,side*(25+depth*2),depth*4,.4,side*(8+depth*5),side*19);
    const release=.31+(1-depth)*.299;
    layer.append(card);
    let frames;
    switch(style){
      case 'fan':
        frames=[start,pose(lift,0,9,.55,0),
          pose(.44,spread*31,spread*spread*12-9,.54,spread*48),
          pose(.59,spread*31,spread*spread*12-9,.54,spread*48),
          pose(land,0,4,.56,0),end];
        break;
      case 'cascade':
        frames=[start,pose(lift,-26,13,.48,-14),
          pose(.35+.25*(1-depth),0,-14,.48,2,-35),
          pose(land,26,12,.48,14),pose(.84,0,0,.55,0),end];
        break;
      case 'cut':
        frames=[start,pose(.2,0,0,.52,0),
          pose(.38,side*27,-side*7,.5,side*12),
          pose(.54,side*23,side*13,.5,-side*9),
          pose(.72,0,side*2,.52,0),end];
        break;
      case 'spiral':
        frames=[start,pose(lift,0,0,.42,0),
          pose(.46,28*Math.cos(angle),21*Math.sin(angle),.38,spread*75),
          pose(.61,-24*Math.sin(angle),18*Math.cos(angle),.38,spread*75+45),
          pose(.8,0,0,.5,0),end];
        break;
      default:
        frames=[start,pose(.16,0,depth*3,.49,-5),
      split(.30),split(release),
      pose(release+.07,side*10,-7+depth*3,.44,side*5,-side*18),
      pose(release+.15,0,depth*3,.48,0),
      pose(.78,0,depth*3,.48,0),
      pose(.88,0,0,1.015,0),pose(1,0,0,1,0)
        ];
    }
    card.animate(frames,{duration,fill:'both'});
  }
  if(!quick)scatterStars(layer,1280);
}
function scatterStars(layer,delay){
  for(let i=0;i<18;i++){
    const star=document.createElement('i'), a=i*Math.PI/9;
    star.textContent='✦';
    layer.append(star);
    const ray=r=>`translate(-50%,-50%) translate(${Math.cos(a)*r}cqw,${Math.sin(a)*r*1.35}cqw) rotate(${r*3}deg)`;
    star.animate([{opacity:0,transform:ray(22)},{opacity:1,offset:.45,transform:ray(48)},
      {opacity:0,transform:ray(54+i%3*3)}],{delay:delay+i%4*30,duration:480,fill:'both'});
  }
}
function reset(){timers.forEach(clearTimeout);timers=[];isFlipping=false;deck=[...pack];for(let i=deck.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[deck[i],deck[j]]=[deck[j],deck[i]]}drawn=[];$('flip').classList.remove('up');$('wrap').className='wrap';ui();show('game');shuffleCards()}
function renderRankFace(face,card){
  const key=card?.rank ? card.rank+card.suit : '';
  if((face.dataset.rankCard||'')===key)return;
  face.querySelector('.rankPrint')?.remove();
  face.classList.toggle('playingFace',!!key);
  face.dataset.rankCard=key;
  if(!key)return;
  const print=document.createElement('span');
  print.className='rankPrint'+(card.y?' redSuit':'');
  print.innerHTML=games.ranks.faceArt(card);
  const caption=document.createElement('span');
  caption.className='rankCaption';
  const title=document.createElement('b');
  title.textContent=card.title;
  caption.append(title,card.t);
  print.append(caption);
  print.setAttribute('role','img');
  print.setAttribute('aria-label',games.ranks.kind(card)+' '+card.title+' '+card.t);
  face.append(print);
}
function draw(){if(isFlipping)return;if(!deck.length){$('sum').textContent=games[mode].summary(drawn);return show('end')}
isFlipping=true;const wait=$('flip').classList.contains('up')?660:0;$('flip').classList.remove('up');$('wrap').classList.remove('fx');ui();
later(()=>{const c=deck.pop();drawn.push(c);renderRankFace($('kind').parentElement,c);$('wrap').className='wrap'+(c.y?'':' purple');$('kind').textContent=games[mode].kind(c);$('name').textContent=c.n;$('text').textContent=c.t;$('rule').textContent=games[mode].hint(c);$('flip').classList.add('up');ui();
later(()=>{$('wrap').classList.add('fx');for(let i=0;i<16;i++){const s=document.createElement('span'),a=i/16*6.283;s.className='spark';s.textContent=i%2?'✦':'✨';s.style.cssText=`left:48%;top:48%;--x:${Math.cos(a)*60}cqw;--y:${Math.sin(a)*75}cqw`;$('wrap').append(s);later(()=>s.remove(),1200)}},350);
later(()=>{isFlipping=false;ui()},1100)},wait)}
function modal(h){$('dbody').innerHTML=h;$('dlg').showModal()}
$('mobileTools').onclick=()=>{
  const menu=$('toolMenu');
  $('toolItems').replaceChildren();
  $('switchGame').open=false;
  $('toolItems').before($('switchGame'));
  if(!$('golfLocal').hidden && window.GolfApp){
    $('switchGame').hidden=true;
    const entries=[
      ['ตารางคะแนน',()=>GolfApp.openScorecard()],
      ['เลือกสนาม / ด่าน',()=>GolfApp.openLocalPicker()],
      ['กติกา',()=>showRules(games.golf)],
      [GolfApp.isSoundEnabled()?'ปิดเสียง':'เปิดเสียง',()=>GolfApp.toggleSound()],
      ['เริ่มหลุมนี้ใหม่',()=>GolfApp.resetLocalHole()],
      ['กลับหน้าเลือกเกม',()=>leaveGame()]
    ];
    for(const [label,run] of entries){
      const item=document.createElement('button');
      item.textContent=label;
      item.onclick=()=>{menu.close();run();};
      $('toolItems').append(item);
    }
    menu.showModal();
    return;
  }
  const tools=!$('online').hidden ? ['#golfScoreOpen','#roomRules','#golfSoundToggle','#logOpen','#resetRoom','#depart'] :
    $('game').hidden ? ['#hist2','#end .mute','#end .leave'] :
    ['#rules','#hist','#game .mute','#reset','#game .leave'];
  if(!$('online').hidden&&!$('privateAmbience').hidden)tools.unshift('#privateAmbience');
  if(!$('online').hidden && !$('table').hidden && !$('playerCount').hidden){
    tools.unshift('#playerCount');
  }
  for(const selector of tools){
    const original=document.querySelector(selector);
    if(!original||original.hidden)continue;
    const item=document.createElement('button');
    item.textContent=original.textContent;
    item.onclick=()=>{
      menu.close();
      original.click();
    };
    $('toolItems').append(item);
  }
  menu.showModal();
};
const history_=()=>{modal('<h2>ประวัติไพ่ (ล่าสุดอยู่บน)</h2><ul>'+(drawn.map((c,i)=>`<li class="${c.y?'y':''}"><b>${i+1}. ${c.n}</b><br>${c.t}</li>`).reverse().join('')||'<li>ยังไม่ได้เปิดไพ่</li>')+'</ul>');
};
['#EF4444','#FACC15','#22C55E','#38BDF8','#EC4899'].forEach((c,i,a)=>{for(let k=0;k<3;k++){const l=document.createElement('i');l.style.cssText=`--c:${a[(i+k*2)%5]};animation-delay:${(i+k)%4*.4}s;margin-top:${(i+k)%2*9}px`;document.querySelector('.lights').append(l)}});
let cutTimer;
function enter(){if($('cut').hidden)return;clearTimeout(cutTimer);$('cut').hidden=true;$('cut').innerHTML='';reset()}
$('start').onclick=()=>{
  window.scrollTo(0,0);
  if(mode==='golf'){
    ambience.setMode('local:golf');
    $('home').hidden=true;
    $('game').hidden=true;
    $('end').hidden=true;
    GolfApp.openLocal();
    return;
  }
  if(mode==='ranks'){
    pack=games.ranks.packIds(Number($('localPacks').value)).map(id=>games.ranks.cards[id]);
    ambience.setMode('local:ranks');
    return reset();
  }
  ambience.setMode('local:'+mode);const c=$('cut');c.innerHTML=`<div class="curtain l"></div><div class="curtain r"></div><div><div class="hero"><div class="back">🎄</div></div><p class="cap"><span style="animation-delay:.9s">คืนคริสต์มาสมาถึงแล้ว</span><span style="animation-delay:2.1s">${games[mode].intro}</span><span style="animation-delay:3.3s">เปิดไพ่!</span></p></div><small>แตะเพื่อข้าม</small>`;const i=new Image();i.alt='';i.src=CARD_BACK_IMAGE;c.querySelector('.back').append(i);$('home').hidden=true;c.hidden=false;c.focus();cutTimer=setTimeout(enter,4500)};
$('cut').onclick=enter;$('cut').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();enter()}};$('again').onclick=reset;$('draw').onclick=$('wrap').onclick=draw;$('hist').onclick=$('hist2').onclick=history_;
function leaveGame(){
  timers.forEach(clearTimeout);
  if(window.GolfApp)GolfApp.closeLocal();
  ambience.setMode(null);
  show('home');
  window.scrollTo(0,0);
}
document.querySelectorAll('.leave').forEach(btn=>btn.onclick=()=>{
  if($('game').hidden||!drawn.length)return leaveGame();
  modal('<h2>กลับไปเลือกเกม?</h2><p>ประวัติรอบนี้จะหายไป</p><button class="main" id="leaveNow">กลับหน้าเลือกเกม</button>');
  $('leaveNow').onclick=()=>{$('dlg').close();leaveGame()};
});
function showDmRules(game){
  const factions=[
    ['ฝ่ายประชาชน','ไม่มีฆาตกรที่ลงมือได้เหลืออยู่',false],
    ['ฝ่ายฆาตกร','เหลือสมาชิกอย่างน้อยเท่าฝ่ายประชาชน โดยยังมีฆาตกรที่ลงมือได้',true]
  ];
  const roles=Object.entries({civilian:'สามัญชน',...game.roles});
  const panels=factions.map(([label,goal,killer])=>{
    const cards=roles.filter(([id])=>Object.hasOwn(game.killers,id)===killer)
      .map(([id,name])=>`<article><img src="output/imagegen/dm/roles/${id}.webp" alt="" width="100" height="150">
        <div><h3>${name}</h3><p>${game.abilities[id]}</p></div></article>`).join('');
    return `<section aria-label="${label}" class="${killer?'assassins':'citizens'}">
      <p class="dmGoal"><b>ชนะเมื่อ</b> ${goal}</p><div class="dmCast">${cards}</div></section>`;
  });
  panels.push(`<section aria-label="วิธีเล่น" class="dmHow">${game.rules}</section>`);
  const labels=[...factions.map(([label])=>label),'วิธีเล่น'];
  modal(`<div class="gameGuide dmManual"><h2>${game.title}</h2>
    <nav aria-label="กติกาเกม">${labels.map((label,i)=>`<button aria-pressed="${i===0}">${label}</button>`).join('')}</nav>
    ${panels.join('')}</div>`);
  const body=$('dbody'), buttons=body.querySelectorAll('nav button'), sections=body.querySelectorAll('section');
  function select(index){
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
    sections.forEach((section,i)=>section.hidden=index!==i);
    body.scrollTop=0;
  }
  buttons.forEach((button,i)=>button.onclick=()=>select(i));
  select(0);
}
function showRules(game){
  if(game===games.dm)return showDmRules(game);
  const content=Array.isArray(game.rules)?game.rules.join(''):game.rules;
  modal('<div class="gameGuide"><h2>'+game.title+'</h2>'+content+'</div>');
  $('dbody').scrollTop=0;
}
$('rules').onclick=()=>showRules(games[mode]);
$('reset').onclick=()=>{modal('<h2>สับไพ่เริ่มใหม่?</h2><p>ประวัติรอบนี้จะหายไป</p><button id="yes" class="main">สับใหม่</button>');$('yes').onclick=()=>{$('dlg').close();reset()}};

$('wrap').onpointermove=e=>{const r=$('wrap').getBoundingClientRect();$('tilt').style.transform=`translateY(-6px) rotateY(${((e.clientX-r.left)/r.width-.5)*10}deg) rotateX(${(.5-(e.clientY-r.top)/r.height)*10}deg)`};
$('wrap').onpointerleave=$('wrap').onpointerup=$('wrap').onpointercancel=()=>$('tilt').style.transform='';
