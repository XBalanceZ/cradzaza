const dmGuideUI=(()=>{
  const voice=$('dmVoice'),guide=$('dmGuide'),caption=$('dmNarration');
  const system=window.matchMedia('(prefers-reduced-motion: reduce)');
  let current=null,last='',serial=0;
  function read(key){
    try{return localStorage.getItem(key)==='1'}catch{return false}
  }
  function save(key,on){
    try{localStorage.setItem(key,on?'1':'0')}catch{}
  }
  let muted=read('dm.muted');
  function preferences(){
    $('dmSound').textContent=muted?'เปิดเสียงนำเกม':'ปิดเสียงนำเกม';
    $('dmSound').setAttribute('aria-pressed',String(!muted));
    $('dmReplay').disabled=muted;
  }
  const retry=$('dmAudioHint');
  let interrupted=false;
  // Prime the same audio element from a display gesture without narrating preview.
  function unlock(){
    if(muted||document.hidden||!voice.paused)return;
    voice.src='data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
    voice.play().catch(()=>{});
  }
  function stop(){
    interrupted=false;
    serial++;
    voice.pause();
    voice.removeAttribute('src');
    voice.load();
    retry.hidden=true;
  }
  const textOnly=cue=>['preview','flow/preview','verdict','finished'].includes(cue);
  function play(cue){
    stop();
    if(muted||!cue||textOnly(cue)||current?.you!==-1)return;
    if(document.hidden){interrupted=true;return}
    const attempt=serial;
    voice.src='audio/dm/'+cue+'.wav';
    voice.play().catch(()=>{
      if(attempt===serial)retry.hidden=false;
    });
  }
  function cueFor(s){
    const key=s.guideCue||(s.stage==='ballot'&&s.ballot.number===2?'finalVote':s.stage);
    return Object.hasOwn(window.dmGuideCues,key)?key:null;
  }
  $('dmReplay').onclick=()=>play(cueFor(current)||'prepare');
  $('dmSound').onclick=()=>{
    muted=!muted;
    save('dm.muted',muted);
    preferences();
    play(cueFor(current));
  };
  system.addEventListener?.("change",()=>{if(current && system.matches)caption.getAnimations?.().forEach(a=>a.cancel())});
  retry.onclick=()=>{if(current)play(cueFor(current))};
  function pauseGuide(){
    if(current?.you!==-1||muted||textOnly(cueFor(current)))return;
    if(!voice.ended){
      interrupted=true;
      serial++;
      voice.pause();
    }
  }
  function resumeGuide(){
    if(interrupted&&current&&!document.hidden)play(cueFor(current));
  }
  document.addEventListener('visibilitychange',()=>document.hidden?pauseGuide():resumeGuide());
  addEventListener('pagehide',pauseGuide);
  addEventListener('pageshow',resumeGuide);
  function sync(s){
    if(s?.mode!=='dm'||s.phase!=='playing'){
      if(current)stop();
      current=null;
      last='';
      guide.hidden=true;
      caption.textContent='';
      return;
    }
    current=s;
    guide.hidden=false;
    preferences();
    const screen=s.you===-1,cue=cueFor(s);
    $('dmSound').hidden=!screen;
    $('dmReplay').hidden=!screen||textOnly(cue);
    $('dmReplay').textContent=cue?'ฟังอีกครั้ง':'ลองเสียง';
    const leader=s.players.find(p=>p.id===s.leaderId);
    const manage=!!leader&&!!s.settings;
    $('dmLeadLabel').hidden=!manage;
    $('dmLeaderText').textContent=leader?.id===s.you?'คุณเป็นผู้นำเกม':leader&&!manage?'ผู้นำเกม · '+leader.name:'';
    if(manage){
      const select=$('dmLead');
      const seats=s.players.filter(p=>s.guideSeats.includes(p.id));
      if(select.options.length!==seats.length||seats.some((p,i)=>select.options[i].value!==String(p.id)||select.options[i].text!==p.name)){
        select.replaceChildren(...seats.map(p=>new Option(p.name,p.id)));
      }
      select.value=s.leaderId;
    }
    const key=[s.code,s.roundId,s.nightNumber,s.guideStep,cue].join('/');
    if(last===key)return;
    last=key;
    caption.textContent=window.dmGuideCues[cue]||'เมื่อพร้อม ให้ทุกคนดูข้อความบนมือถือ';
    if(!system.matches)caption.animate?.([{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:260});
    if(screen)play(cue);
  }
  return {sync,unlock};
})();
