const CARD_BACK_IMAGE="card-back.jpg"; // ใส่ URL/Path รูปอื่นแทนได้
const CUSTOM_BGM_URL=""; // ใส่ไฟล์ .mp3 ของคุณได้
const $=id=>document.getElementById(id);
let deck=[],drawn=[],isFlipping=false,timers=[];
const later=(f,ms)=>timers.push(setTimeout(f,ms));
document.querySelectorAll('.back').forEach(b=>{const i=new Image();i.alt='';i.onerror=()=>i.remove();i.src=CARD_BACK_IMAGE;b.append(i)});
for(let i=0;i<24;i++){const s=document.createElement('span');s.className='snow';s.textContent=i%4?'•':'❄';s.style.cssText=`left:${Math.random()*97}%;animation-duration:${8+Math.random()*9}s;animation-delay:-${Math.random()*15}s`;document.body.append(s)}
let mode='party', pack=games.party.cards;
document.querySelectorAll('[data-game]').forEach(btn=>btn.onclick=()=>{
  mode=btn.dataset.game;
  $('start').hidden=mode==='spy';
  $('screenHost').classList.toggle('main',mode==='spy');
  if(mode!=='spy')pack=games[mode].cards;
  $('title').textContent=btn.querySelector('strong').textContent;
  document.querySelectorAll('[data-game]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
});
function show(id){window.scrollTo(0,0);['home','game','end'].forEach(x=>$(x).hidden=x!==id)}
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
  animateShuffle(layer,back);
  later(()=>{
    layer.remove();
    wrap.classList.remove('mixing');
    isFlipping=false;
    ui();
  },1850);
}
function animateShuffle(layer,back){
  const pose=(offset,x,y,size,angle,tilt=0)=>({
    offset, transform:`perspective(900px) translate(${x}%,${y}%) scale(${size}) rotateZ(${angle}deg) rotateY(${tilt}deg)`,
    easing:'cubic-bezier(.22,.72,.3,1)'
  });
  for(let i=0;i<14;i++){
    const card=back.cloneNode(true), side=i%2?1:-1, depth=1-i/13;
    const split=t=>pose(t,side*(25+depth*2),depth*4,.4,side*(8+depth*5),side*19);
    const release=.31+i*.023;
    layer.append(card);
    card.animate([
      pose(0,0,0,1,0),pose(.16,0,depth*3,.49,-5),
      split(.30),split(release),
      pose(release+.07,side*10,-7+depth*3,.44,side*5,-side*18),
      pose(release+.15,0,depth*3,.48,0),
      pose(.78,0,depth*3,.48,0),
      pose(.88,0,0,1.015,0),pose(1,0,0,1,0)
    ],{duration:1850,fill:'both'});
  }
  scatterStars(layer,1280);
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
function draw(){if(isFlipping)return;if(!deck.length){$('sum').textContent=games[mode].summary(drawn);return show('end')}
isFlipping=true;const wait=$('flip').classList.contains('up')?660:0;$('flip').classList.remove('up');$('wrap').classList.remove('fx');ui();
later(()=>{const c=deck.pop();drawn.push(c);$('wrap').className='wrap'+(c.y?'':' purple');$('kind').textContent=games[mode].kind(c);$('name').textContent=c.n;$('text').textContent=c.t;$('rule').textContent=games[mode].hint(c);$('flip').classList.add('up');ui();
later(()=>{$('wrap').classList.add('fx');for(let i=0;i<16;i++){const s=document.createElement('span'),a=i/16*6.283;s.className='spark';s.textContent=i%2?'✦':'✨';s.style.cssText=`left:48%;top:48%;--x:${Math.cos(a)*60}cqw;--y:${Math.sin(a)*75}cqw`;$('wrap').append(s);later(()=>s.remove(),1200)}},350);
later(()=>{isFlipping=false;ui()},1100)},wait)}
// เสียง: กล่องดนตรี (Jingle Bells) หรือไฟล์ของคุณ
let ac,gain,loop,at=0,step=0,on=false,mp3=null,off;
const SONG='E E E2 E E E2 E G C D E4 F F F F F E E E E D D E D2 G2 E E E2 E E E2 E G C D E4 F F F F F E E E G G F D C4'.split(' ');
const HZ={C:523.25,D:587.33,E:659.25,F:698.46,G:783.99};
function tick(){while(at<ac.currentTime+.6){const n=SONG[step++%SONG.length];[[1,.5],[3,.08]].forEach(([m,v])=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=HZ[n[0]]*m;g.gain.setValueAtTime(v,at);g.gain.exponentialRampToValueAtTime(.001,at+1.1);o.connect(g).connect(gain);o.start(at);o.stop(at+1.2)});at+=.28*(+n[1]||1)}}
function synth(){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;if(!ac){ac=new A;gain=ac.createGain();gain.connect(ac.destination);gain.gain.value=0}ac.resume();clearInterval(loop);at=Math.max(at,ac.currentTime+.05);tick();loop=setInterval(tick,150);gain.gain.setTargetAtTime(.25,ac.currentTime,.05)}
function music(v){on=v;clearTimeout(off);if(v){if(CUSTOM_BGM_URL&&mp3!==false){mp3=mp3||Object.assign(new Audio(CUSTOM_BGM_URL),{loop:true,volume:.4});mp3.play().catch(()=>{mp3=false;if(on)synth()})}else synth()}else{if(mp3)mp3.pause();if(ac){clearInterval(loop);gain.gain.setTargetAtTime(0,ac.currentTime,.03);off=setTimeout(()=>ac.suspend(),200)}}
document.querySelectorAll('.mute').forEach(b=>b.textContent=v?'🔊 ปิดเพลง':'🔇 เปิดเพลง')}
addEventListener('pagehide',()=>{if(on)music(false)});
function modal(h){$('dbody').innerHTML=h;$('dlg').showModal()}
$('mobileTools').onclick=()=>{
  const menu=$('toolMenu');
  const tools=!$('online').hidden ? ['#roomRules','#logOpen','#depart'] :
    $('game').hidden ? ['#hist2','#end .mute','#end .leave'] :
    ['#rules','#hist','#game .mute','#reset','#game .leave'];
  $('toolItems').replaceChildren();
  for(const selector of tools){
    const original=document.querySelector(selector);
    if(original.hidden)continue;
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
  music(true);const c=$('cut');c.innerHTML=`<div class="curtain l"></div><div class="curtain r"></div><div><div class="hero"><div class="back">🎄</div></div><p class="cap"><span style="animation-delay:.9s">คืนคริสต์มาสมาถึงแล้ว</span><span style="animation-delay:2.1s">${games[mode].intro}</span><span style="animation-delay:3.3s">เปิดไพ่!</span></p></div><small>แตะเพื่อข้าม</small>`;const i=new Image();i.alt='';i.src=CARD_BACK_IMAGE;c.querySelector('.back').append(i);$('home').hidden=true;c.hidden=false;c.focus();cutTimer=setTimeout(enter,4500)};
$('cut').onclick=enter;$('cut').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();enter()}};$('again').onclick=reset;$('draw').onclick=$('wrap').onclick=draw;$('hist').onclick=$('hist2').onclick=history_;
function leaveGame(){
  timers.forEach(clearTimeout);
  music(false);
  show('home');
  window.scrollTo(0,0);
}
document.querySelectorAll('.leave').forEach(btn=>btn.onclick=()=>{
  if($('game').hidden||!drawn.length)return leaveGame();
  modal('<h2>กลับไปเลือกเกม?</h2><p>ประวัติรอบนี้จะหายไป</p><button class="main" id="leaveNow">กลับหน้าเลือกเกม</button>');
  $('leaveNow').onclick=()=>{$('dlg').close();leaveGame()};
});
$('rules').onclick=()=>modal(games[mode].rules);
$('reset').onclick=()=>{modal('<h2>สับไพ่เริ่มใหม่?</h2><p>ประวัติรอบนี้จะหายไป</p><button id="yes" class="main">สับใหม่</button>');$('yes').onclick=()=>{$('dlg').close();reset()}};
document.querySelectorAll('.mute').forEach(b=>b.onclick=()=>music(!on));
$('wrap').onpointermove=e=>{const r=$('wrap').getBoundingClientRect();$('tilt').style.transform=`translateY(-6px) rotateY(${((e.clientX-r.left)/r.width-.5)*10}deg) rotateX(${(.5-(e.clientY-r.top)/r.height)*10}deg)`};
$('wrap').onpointerleave=$('wrap').onpointerup=$('wrap').onpointercancel=()=>$('tilt').style.transform='';
