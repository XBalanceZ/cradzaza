(()=>{
  const key='cradzaza.room';
  let session=null,state=null,busy=false,visible=false,queued=null;
  const message=$('notice');

  async function showInvite(code){
    const current=session;
    const canvas=$('qr'),copy=$('copyInvite'),hint=$('inviteHint');
    canvas.hidden=copy.hidden=true;
    hint.textContent='กำลังสร้าง QR Code…';
    try{
      const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...current,action:'invite'}),signal:AbortSignal.timeout(8000)});
      const {rows,url,error}=await response.json();
      if(session!==current || $('invite').hidden || state.code!==code)return;
      if(!response.ok){hint.textContent=error;return}
      const ctx=canvas.getContext('2d'), scale=12;
      canvas.width=canvas.height=(rows.length+8)*scale;
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#000';
      rows.forEach((row,y)=>[...row].forEach((cell,x)=>{
        if(cell==='1')ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
      }));
      canvas.hidden=copy.hidden=false;
      hint.textContent=new URL(url).hostname!==location.hostname?'ให้เพื่อนเชื่อมต่อ Wi-Fi เดียวกัน':'สแกนแล้วใส่ชื่อของคุณ';
      copy.textContent='คัดลอกลิงก์ห้อง';
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(url);copy.textContent='คัดลอกแล้ว'}
        catch{prompt('คัดลอกลิงก์เข้าห้อง',url)}
      };
    }catch{if(session===current)hint.textContent='สร้าง QR Code ไม่สำเร็จ ใช้รหัสห้องด้านบนได้เลย'}
  }
  function cover(){
    visible=false;
    $('private').hidden=true;
    $('private').replaceChildren();
    $('peek').textContent='เปิดดูไพ่ของฉัน';
    $('cover').hidden=false;
  }
  let stopEffect=()=>{};
  function screenEffect(s,previous){
    const card=$('liveCard');
    if(s.you!==-1 || s.phase!=='playing'){
      stopEffect();
      return;
    }
    const start=previous?.phase!=='playing';
    if(!start && previous.revealed===s.revealed && previous.shown===s.shown && (previous.history?.length===s.history?.length)
      && previous.names[previous.turn]===s.names[s.turn])return;
    stopEffect();
    if(!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const layer=document.createElement('span');
    layer.className='shuffle liveFx';
    layer.setAttribute('aria-hidden','true');
    const back=card.querySelector('.back');
    const face=$('liveFace');
    const phase=s.revealed?'opening':start?'dealing':'passing';
    const duration={opening:1150,dealing:1850,passing:600}[phase];
    card.append(layer);
    card.classList.add(phase);
    const timer=setTimeout(()=>stopEffect(),duration);
    stopEffect=()=>{
      clearTimeout(timer);
      layer.remove();
      card.classList.remove(phase);
      stopEffect=()=>{};
    };
    if(phase==='dealing'){
      animateShuffle(layer,back);
    }else if(phase==='opening'){
      const copy=back.cloneNode(true);
      copy.hidden=false;
      layer.append(copy);
      copy.animate([{transform:'perspective(900px) rotateY(0deg)'},
        {transform:'perspective(900px) scale(1.06) rotateY(-90deg)',opacity:0}],
        {duration:260,easing:'ease-in',fill:'forwards'});
      scatterStars(layer,330);
    }else if(!face.hidden){
      const outgoing=face.cloneNode(true);
      outgoing.removeAttribute('id');
      outgoing.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
      outgoing.className='outgoing '+(face.classList.contains('gold')?'gold':'');
      layer.append(outgoing);
    }
  }
  function renderDisplay(s,previous){
    screenEffect(s,previous);
    const screen=s.you===-1, active=s.display && s.phase==='playing';
    const mine=s.turn===s.you;
    $('table').classList.toggle('live',!!active);
    $('table').classList.toggle('bigScreen',screen);
    $('playerCount').hidden=!screen;
    $('playerCount').textContent='ผู้เล่น · '+s.names.length+' คน';
    $('roomRules').hidden=false;
    $('stageLive').hidden=!active;
    $('depart').textContent=screen?'ปิดห้อง':'ออกจากห้อง';
    $('pass').hidden=!active||(!screen&&!mine)||!s.revealed;
    $('liveCard').disabled=!active||!mine||s.revealed;
    const card=active && s.shown!=null?games[s.mode].cards[s.shown]:null;
    $('liveFace').hidden=!card;
    $('liveCard').querySelector('.back').hidden=!!card;
    $('liveKind').textContent=card?games[s.mode].kind(card):'';
    $('liveTitle').textContent=card?.n||'';
    $('liveText').textContent=card?.t||'';
    $('liveRule').textContent=card?games[s.mode].hint(card):'';
    if(!active)return;
    const name=s.names[s.turn];
    $('roomStatus').textContent=(mine?'ตาของคุณ · ':'ตาของ ')+name;
    $('cue').textContent=s.revealed?(screen?'เปิดไพ่แล้ว':mine?'ไพ่ของคุณกำลังแสดงบนจอกลาง':'ดูไพ่บนจอกลาง'):
      mine?'แตะไพ่เพื่อเปิดให้ทุกคนเห็นบนจอกลาง':'รอ '+name+' แตะไพ่บนมือถือ';
    $('liveFace').classList.toggle('gold',!!card?.y);
    $('pass').textContent=!s.leftCount?'จบรอบ':s.names.length===1?'ใบถัดไป →':'ส่งคิวให้ '+s.names[(s.turn+1)%s.names.length]+' →';
    $('roomTitle').textContent=games[s.mode].title+'　·　เหลือ '+s.leftCount+' ใบ';
  }
  function render(s){
    if(state?.version===s.version && state.code===s.code)return;
    if(!state || state.hand.length!==s.hand.length)cover();
    const previous=state;
    state=s;
    $('home').hidden=true;
    $('online').hidden=false;
    $('entry').hidden=true;
    $('table').hidden=false;
    $('roomCode').textContent=s.code;
    $('roomTitle').textContent=games[s.mode].title;
    $('members').textContent=s.names.map((n,i)=>n+(i===s.you?' (คุณ)':'')+(i===0&&!s.display?' ♛':'')).join('　·　');
    const waiting=s.phase==='waiting',playing=s.phase==='playing';
    $('table').classList.toggle('started',!waiting);
    const host=s.display?s.you===-1:s.you===0;
    const showQR=host && (waiting || s.display);
    $('logOpen').hidden=waiting&&s.you!==-1;
    const count=s.history?.length??s.hand.length;
    $('logOpen').textContent='ประวัติไพ่ · '+count;
    $('logOpen').setAttribute('aria-label',s.you===-1?'ประวัติไพ่ทั้งวง':'ประวัติไพ่ของฉัน');
    if($('roundLog').open){
      if(waiting || !count)$('roundLog').close();
      else if(count!==(previous?.history?.length??previous?.hand.length))fillLog();
    }
    if(showQR && $('invite').hidden){
      $('invite').hidden=false;
      showInvite(s.code);
    }
    $('invite').hidden=!showQR;
    $('roomStatus').textContent=waiting?(host?'ส่งรหัสให้เพื่อนเข้าห้อง':'รอเจ้าของห้องเริ่มเกม')+' · '+s.names.length+' คน':
      playing?(s.turn===s.you?'ถึงตาคุณแล้ว':'รอ '+s.names[s.turn]+' จั่วไพ่')+' · เหลือ '+s.leftCount+' ใบ':'จบรอบแล้ว';
    $('begin').hidden=playing||!host;
    $('begin').disabled=s.names.length<(s.display?1:2);
    $('begin').textContent=waiting?'เริ่มเกม':'เล่นอีกรอบ';
    $('take').hidden=!!s.display||!playing||s.turn!==s.you;
    $('mine').hidden=waiting||!!s.display;
    renderDisplay(s,previous);
    $('peek').disabled=!s.hand.length;
    $('personal').textContent='ไพ่ของฉัน · '+s.hand.length+' ใบ';
  }
  function fillLog(){
    const entries=state.history??state.hand.map(id=>({id,name:state.names[state.you]}));
    $('logTitle').textContent=state.you===-1?'ประวัติไพ่ทั้งวง':'ประวัติไพ่ของฉัน';
    const list=$('logCards');
    list.replaceChildren();
    if(!entries.length)list.textContent='ยังไม่มีไพ่ที่เปิดในรอบนี้';
    entries.forEach(({id,name},index)=>{
      const card=games[state.mode].cards[id];
      const row=document.createElement('li'),heading=document.createElement('strong');
      row.className=card.y?'y':'';
      heading.textContent=(index+1)+' · '+name+' — '+card.n;
      row.append(heading,document.createElement('br'),card.t);
      list.prepend(row);
    });
  }
  $('logOpen').onclick=()=>{fillLog();$('roundLog').showModal()};
  $('roomRules').onclick=()=>{if(state)modal(games[state.mode].rules)};
  $('roundLog').onclose=()=>$('logCards').replaceChildren();
  function exit(){
    if($('roundLog').open)$('roundLog').close();
    stopEffect();
    session=state=null;
    $('invite').hidden=true;
    $('joinCode').value='';
    try{sessionStorage.removeItem(key)}catch{}
    cover();
    $('online').hidden=true;
    $('entry').hidden=false;
    $('table').hidden=true;
    $('home').hidden=false;
    message.textContent='';
  }
  async function send(action,display=false){
    if(busy){
      if(busy==='state' && action!=='state')queued={action,version:state?.version};
      return;
    }
    if(location.protocol==='file:'){
      message.textContent='บน Mac ให้ดับเบิลคลิก Start-Cradzaza.command ในโฟลเดอร์เกม แล้วเล่นผ่านหน้าเว็บที่เปิดขึ้น';
      return;
    }
    busy=action;
    try{
      const payload=session?{...session,version:state?.version}:{mode,display,name:$('nickname').value,code:$('joinCode').value.trim().toUpperCase()};
      const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...payload,action}),signal:AbortSignal.timeout(8000)});
      const result=await response.json();
      if(!response.ok){
        if(response.status===403 && ['state','leave'].includes(action)){
          exit();alert(result.error);return;
        }
        message.textContent=result.error;
        return;
      }
      if(result.left){exit();return}
      if(result.token){
        session={code:result.code,token:result.token};
        try{sessionStorage.setItem(key,JSON.stringify(session))}catch{}
      }
      message.textContent='';
      render(result);
    }catch{
      message.textContent=session?'เชื่อมต่อไม่ได้ กำลังลองใหม่…':'เชื่อมต่อไม่ได้ ตรวจสอบว่าเว็บเปิดผ่าน server.mjs';
    }finally{
      busy=false;
      const pending=queued;
      queued=null;
      if(pending && session && pending.version===state?.version)send(pending.action);
    }
  }
  $('screenHost').onclick=()=>{
    if(busy)return;
    showOnline();
    $('entry').hidden=true;
    message.textContent='กำลังสร้างห้อง…';
    send('create',true);
  };
  $('liveCard').onclick=()=>send('draw');
  $('pass').onclick=()=>send('next');
  function showOnline(){
    $('home').hidden=true;
    $('online').hidden=false;
  }
  $('backHome').onclick=()=>{if(!busy)exit()};
  for(const [id,action] of Object.entries({join:'join',begin:'start',take:'draw'}))
    $(id).onclick=()=>send(action);
  $('depart').onclick=()=>{if(confirm(state?.you===-1?'ปิดห้องสำหรับทุกคน?':'ออกจากห้องและทิ้งไพ่ของคุณ?'))send('leave')};
  $('peek').onclick=()=>{
    if(visible)return cover();
    const cards=games[state.mode].cards;
    visible=true;
    $('cover').hidden=true;
    $('private').hidden=false;
    $('peek').textContent='ซ่อนไพ่ของฉัน';
    for(const id of [...state.hand].reverse()){
      const c=cards[id],item=document.createElement('li'),title=document.createElement('strong');
      item.className=c.y?'y':'';
      title.textContent=c.n;
      item.append(title,document.createElement('br'),c.t);
      $('private').append(item);
    }
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cover();else if(session)send('state')});
  addEventListener('pagehide',cover);
  try{session=JSON.parse(sessionStorage.getItem(key))}catch{}
  const inviteCode=/^#join=([A-F0-9]{8})$/i.exec(location.hash)?.[1].toUpperCase();
  if(inviteCode && !session){
    showOnline();
    $('joinCode').value=inviteCode;
    $('nickname').focus();
    history.replaceState(null,'',location.pathname);
  }
  if(session){
    $('home').hidden=true;
    $('online').hidden=false;
    $('entry').hidden=true;
    $('table').hidden=true;
    message.textContent='กำลังกลับเข้าห้อง…';
    send('state');
  }
  $('forget').onclick=()=>{if(!busy)exit()};
  function poll(){
    if(session&&!document.hidden&&!busy)send('state');
    setTimeout(poll,state?.display?650:1500);
  }
  setTimeout(poll,1500);
})();
