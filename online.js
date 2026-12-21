(()=>{
  const key='cradzaza.room';
  let session=null,state=null,busy=false,visible=false;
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
  function render(s){
    if(state?.version===s.version && state.code===s.code)return;
    if(!state || state.hand.length!==s.hand.length)cover();
    state=s;
    $('home').hidden=true;
    $('online').hidden=false;
    $('entry').hidden=true;
    $('table').hidden=false;
    $('roomCode').textContent=s.code;
    $('roomTitle').textContent=games[s.mode].title;
    $('members').textContent=s.names.map((n,i)=>n+(i===s.you?' (คุณ)':'')+(i===0?' ♛':'')).join('　·　');
    const waiting=s.phase==='waiting',playing=s.phase==='playing';
    const showQR=waiting && s.you===0;
    if(showQR && $('invite').hidden){
      $('invite').hidden=false;
      showInvite(s.code);
    }
    $('invite').hidden=!showQR;
    $('roomStatus').textContent=waiting?'ส่งรหัสให้เพื่อนเข้าห้อง · '+s.names.length+'/12 คน':
      playing?(s.turn===s.you?'ถึงตาคุณแล้ว':'รอ '+s.names[s.turn]+' จั่วไพ่')+' · เหลือ '+s.leftCount+' ใบ':'จบรอบแล้ว';
    $('begin').hidden=playing||s.you!==0;
    $('begin').disabled=s.names.length<2;
    $('begin').textContent=waiting?'เริ่มเกม':'เล่นอีกรอบ';
    $('take').hidden=!playing||s.turn!==s.you;
    $('mine').hidden=waiting;
    $('peek').disabled=!s.hand.length;
    $('personal').textContent='ไพ่ของฉัน · '+s.hand.length+' ใบ';
  }
  function exit(){
    session=state=null;
    $('invite').hidden=true;
    $('create').hidden=$('entryOr').hidden=false;
    $('joinCode').value='';
    try{sessionStorage.removeItem(key)}catch{}
    cover();
    $('online').hidden=true;
    $('entry').hidden=false;
    $('table').hidden=true;
    $('home').hidden=false;
    message.textContent='';
  }
  async function send(action){
    if(busy)return;
    if(location.protocol==='file:'){
      message.textContent='โหมดออนไลน์ต้องเปิดผ่านเซิร์ฟเวอร์ node server.mjs';
      return;
    }
    busy=true;
    try{
      const payload=session?{...session,version:state?.version}:{mode,name:$('nickname').value,code:$('joinCode').value.trim().toUpperCase()};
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
    }finally{busy=false}
  }
  $('openOnline').onclick=()=>{
    $('home').hidden=true;
    $('online').hidden=false;
    $('create').textContent='สร้างห้อง · '+games[mode].title;
    $('nickname').focus();
  };
  $('backHome').onclick=()=>{if(!busy)exit()};
  for(const [id,action] of Object.entries({create:'create',join:'join',begin:'start',take:'draw'}))
    $(id).onclick=()=>send(action);
  $('depart').onclick=()=>{if(confirm('ออกจากห้องและทิ้งไพ่ของคุณ?'))send('leave')};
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
    $('openOnline').click();
    $('joinCode').value=inviteCode;
    $('create').hidden=$('entryOr').hidden=true;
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
  setInterval(()=>{if(session&&!document.hidden)send('state')},1500);
})();
