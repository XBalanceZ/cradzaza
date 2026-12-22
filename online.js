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
    hideRole();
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
  let clockEnd=0;
  const names=new Map();
  const reasons={caught:'จับสายลับได้',wrongAccusation:'จับผิดคน',correctGuess:'สายลับทายถูก',
    wrongGuess:'สายลับทายผิด',survived:'สายลับรอดจากการโหวต'};
  function resultText(s,result){
    const place=s.locations.find(l=>l.id===result.locationId);
    return reasons[result.reason]+' · สายลับ '+(names.get(result.spyId)??result.spyId)+' · '+place.name;
  }
  function updateClock(){
    if(state?.mode!=='spy'||state.you!==-1||!state.deadline)return;
    const seconds=Math.max(0,Math.ceil((clockEnd-performance.now())/1000));
    const text=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    if($('spyClock').textContent!==text)$('spyClock').textContent=text;
  }
  setInterval(updateClock,250);
  let flipAnimation=null;
  function hideRole(){
    flipAnimation?.cancel();
    flipAnimation=null;
    $('spyPeek').setAttribute('aria-pressed','false');
    $('spyBack').hidden=false;
    $('spySecretBody').hidden=true;
    $('spySecretBody').replaceChildren();
    $('spyGuessOptions').replaceChildren();
  }
  $('spyMenuOpen').onclick=()=>{
    hideRole();
    $('spyMenu').showModal();
    $('spyMenu').scrollTop=0;
  };
  for(const [id,target] of Object.entries({spyRulesMenu:'roomRules',spyHistoryMenu:'logOpen',spyExitMenu:'depart'})){
    $(id).onclick=()=>{
      $('spyMenu').close();
      $(target).click();
    };
  }
  addEventListener('blur',hideRole);

  function actionButton(label,run){
    const button=document.createElement('button');
    button.textContent=label;
    button.onclick=run;
    return button;
  }
  function swapRole(){
    if(!$('spySecretBody').hidden)return hideRole();
    const role=state?.private;
    if(!role || document.hidden)return;
    const spy=role.role==='spy';
    const title=document.createElement('strong');
    title.id='spyRole';
    title.textContent=spy?'คุณคือสายลับ':'พลเรือน · '+role.job;
    const art=document.createElement('img');
    art.src='output/imagegen/spyfall/cropped/'+(spy?'spy':role.jobId)+'.png';
    art.alt='';
    const detail=document.createElement('span');
    detail.textContent=spy?'ฟังคำตอบให้ดี คุณทายสถานที่ได้ครั้งเดียว':
      'สถานที่ · '+state.locations.find(l=>l.id===role.locationId).name;
    const body=$('spySecretBody');
    const caption=document.createElement('span');
    caption.append(title,document.createElement('br'),detail);
    body.replaceChildren(art,caption);
    $('spyBack').hidden=true;
    $('spyPeek').setAttribute('aria-pressed','true');
    body.hidden=false;
    if(spy && ['asking','answering','finalVote'].includes(state.stage)){
      const guesses=document.createElement('details'),label=document.createElement('summary');
      label.textContent='ทายสถานที่';
      guesses.append(label);
      for(const place of state.locations){
        guesses.append(actionButton(place.name,()=>{
          hideRole();
          if(confirm('ทายว่า “'+place.name+'” และจบรอบทันที?'))send('spyGuess',false,{locationId:place.id});
        }));
      }
      $('spyGuessOptions').append(guesses);
    }
  }
  $('spyPeek').onclick=async()=>{
    const card=$('spyPeek');
    if(flipAnimation)return hideRole();
    if(!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return swapRole();
    const direction=$('spySecretBody').hidden?1:-1;
    const turn=angle=>'perspective(1000px) rotateY('+angle+'deg)';
    const out=card.animate({transform:[turn(0),turn(direction*90)]},
      {duration:150,easing:'ease-in',fill:'forwards'});
    flipAnimation=out;
    // A blur, menu or state update must never reveal the role later.
    await out.finished.catch(()=>{});
    if(flipAnimation!==out)return;
    out.cancel();
    flipAnimation=null;
    swapRole();
    const incoming=card.animate({transform:[turn(-direction*90),turn(0)]},
      {duration:190,easing:'ease-out'});
    flipAnimation=incoming;
    await incoming.finished.catch(()=>{});
    if(flipAnimation===incoming)flipAnimation=null;
  };

  function renderPhone(s){
    hideRole();
    const panel=$('spyPhone'),actions=$('spyActions');
    actions.replaceChildren();
    panel.hidden=!s.private;
    if(!s.private)$('spyRetry').textContent='';
    if(!s.private)return;
    const role=s.private;
    const others=s.players.filter(p=>p.active && p.id!==s.you);
    if(s.stage!=='finalVote' && role.canAccuse){
      const group=document.createElement('details'),heading=document.createElement('summary');
      heading.textContent='กล่าวหาสายลับ';
      group.open=s.stage==='finalVote';
      group.append(heading);
      for(const player of others){
        group.append(actionButton(player.name,()=>{
          if(confirm('กล่าวหา '+player.name+' และเปิดโหวต?'))send('spyAccuse',false,{targetId:player.id});
        }));
      }
      actions.append(group);
    }
    if(s.stage==='finalVote' && role.canVote){
      const group=document.createElement('details'),heading=document.createElement('summary');
      heading.textContent='โหวตรวม · เลือกผู้ต้องสงสัย';
      group.open=true;
      group.append(heading);
      for(const player of others){
        group.append(actionButton(player.name,()=>send('spyFinalVote',false,{targetId:player.id})));
      }
      group.append(actionButton('งดออกเสียง',()=>send('spyFinalVote',false,{targetId:null})));
      actions.append(group);
    }
    if(s.stage==='voting' && role.canVote){
      for(const [label,agree] of [['เห็นด้วย',true],['ไม่เห็นด้วย',false],['งดออกเสียง',null]]){
        actions.append(actionButton(label,()=>send('spyVote',false,{agree})));
      }
    }else if(s.stage==='voting' && s.vote){
      actions.textContent=s.vote.targetId===s.you?'คุณถูกกล่าวหา จึงไม่มีสิทธิ์ลงเสียง':'ตอบแล้ว · รอผลโหวต';
    }else if(s.stage==='finalVote' && s.vote && !role.canVote){
      actions.textContent='โหวตแล้ว · รอผลรวม '+s.vote.castCount+' / '+s.vote.eligibleCount;
    }
  }
  function renderSpy(s){
    const host=s.you===-1, playing=s.phase==='playing', end=s.phase==='finished';
    const waiting=s.phase==='waiting';
    const count=s.players.filter(p=>!playing||p.active).length;
    for(const p of s.players)names.set(p.id,p.name);
    $('table').className='spyTable'+(playing?' inRound':'');
    const lobby=!host && waiting;
    $('table').classList.toggle('waitingRoom',lobby);
    $('table').classList.toggle('phone',!host);
    $('spyMenuOpen').hidden=false;
    $('spyExitMenu').textContent=host?'ปิดห้อง':'ออกจากห้อง';
    $('spyHistoryMenu').hidden=!host;
    if(host && playing){
      if($('invite').parentNode!==$('spyInviteSlot'))$('spyInviteSlot').append($('invite'));
    }else if($('invite').parentNode!==$('table'))$('table').insertBefore($('invite'),$('members'));
    renderPhone(s);
    for(const id of ['stageLive','mine','take','members','playerCount','roomStatus','codeLabel'])$(id).hidden=true;
    $('spyBoard').hidden=lobby;
    if(lobby){
      for(const id of ['members','roomStatus','codeLabel'])$(id).hidden=false;
      $('members').textContent=s.players.map(p=>p.name+(p.id===s.you?' (คุณ)':'')).join('　·　');
      $('roomStatus').textContent='รอเจ้าของห้องเริ่มเกม · '+count+' คน';
    }
    $('depart').textContent=host?'ปิดห้อง':'ออกจากห้อง';
    $('roomRules').hidden=false;
    $('roomCode').textContent=lobby?s.code:'ห้อง '+s.code;
    $('roomTitle').textContent=games.spy.title;
    $('roomTitle').hidden=!lobby && (!host||playing);
    if(host && $('invite').hidden){
      $('invite').hidden=false;
      showInvite(s.code);
    }
    $('logOpen').hidden=!host;
    $('logOpen').textContent='ประวัติ · '+s.history.length;
    $('logOpen').setAttribute('aria-label','ประวัติรอบ');
    if($('roundLog').open)fillLog();
    $('begin').hidden=!host||playing;
    $('resetRoom').hidden=!host||waiting;
    $('begin').disabled=count<3;
    $('begin').textContent=count<3?'ต้องมี 3 คน · รออีก '+(3-count)+' คน':end?'เล่นอีกรอบ':'เริ่มเกม';
    $('spyControls').hidden=!host;
    $('spyCancel').hidden=!host||!playing;
    $('spyDuration').hidden=playing;
    $('spyVoteDuration').hidden=playing;
    const preview=s.stage==='preview';
    $('table').classList.toggle('preview',preview);
    $('spyStartTimer').hidden=!host||!preview;
    $('spyClock').hidden=!host||!playing||preview;
    $('table').classList.toggle('deciding',!!s.vote||s.stage==='finalVote');
    updateClock();
    $('spyRound').textContent=s.phase==='waiting'?'ห้องรอ':'รอบที่ '+s.roundId;
    $('spyCount').textContent=(playing?'กำลังเล่น ':'พร้อมเล่น ')+count+' คน · รอรอบหน้า '+(s.players.length-count)+' คน';
    $('spyCount').hidden=!host||playing;
    const showMembers=host && waiting && count>0;
    $('spyMembers').hidden=!showMembers;
    $('spyMembers').textContent=showMembers?s.players.map(p=>p.name).join(' · '):'';
    const result=end?s.history.at(-1):null;
    $('spyArt').src='output/imagegen/spyfall/cropped/'+(end?'spy':'card-back')+'.png';
    let cue=host?'สแกน QR เข้าห้อง':'เข้าห้องแล้ว';
    if(host && !playing && !end && count<3)cue='รออีก '+(3-count)+' คน';
    let detail=host?'สแกน QR ด้วยมือถือคนละเครื่อง':'รอจอกลางเริ่มเกม';
    if(result){
      cue=result.winner==='spy'?'สายลับชนะ':'พลเรือนชนะ';
      detail=resultText(s,result);
    }else if(preview){
      cue=host?'ให้ทุกคนดูไพ่บนมือถือ':'แตะไพ่เพื่อดูบทบาท';
      detail=host?'เมื่อทุกคนพร้อม กดเริ่มจับเวลา '+s.durationMinutes+' นาที · โหวต '+s.voteMinutes+' นาที':'รอจอกลางเริ่มจับเวลา';
    }else if(s.stage==='finalVote'){
      cue='หมดเวลาถาม · ทุกคนโหวตพร้อมกัน';
      detail='ลงคะแนนแล้ว '+s.vote.castCount+' / '+s.vote.eligibleCount+' คน · เลือกผู้ต้องสงสัยหรือ งดออกเสียง';
    }else if(s.vote){
      cue=names.get(s.vote.accuserId)+' เปิดโหวตจับ '+names.get(s.vote.targetId);
      detail='ตอบแล้ว '+s.vote.castCount+' / '+s.vote.eligibleCount+' · ต้องเห็นด้วยทุกเสียง';
    }else if(playing){
      cue='ถามตอบกันในวง';
      detail='';
    }
    $('spyCue').textContent=cue;
    if(!host && playing && !s.private){
      $('spyCue').textContent='รอรอบถัดไป';
      detail='คุณเข้ากลางรอบ จะได้รับบทบาทเมื่อเริ่มรอบใหม่';
    }
    $('spyDetail').textContent=detail;
    const rows=[...s.players].sort((a,b)=>b.score-a.score).map(p=>{
      const li=document.createElement('li'),score=document.createElement('b');
      const gain=result?.points[p.id];
      score.textContent=(result?(gain===undefined?'ไม่ได้เล่น':'+'+gain)+' · รวม ':'')+p.score+' แต้ม';
      li.append(p.name+(p.id===s.you?' (คุณ)':'')+(playing&&!p.active?' (รอ)':''),score);
      return li;
    });
    $('spyScores').replaceChildren(...rows);
    $('spyResults').hidden=!result;
    $('spyFinalScores').replaceChildren(...(result?rows.map(row=>row.cloneNode(true)):[]));
    $('spyPlaces').querySelector('p').textContent=s.locations.map(l=>l.name).join(' · ');
  }
  function render(s){
    roomMusicUI.sync(s,session);
    if(s.mode==='spy')clockEnd=performance.now()+s.deadline-s.serverNow;
    if(state?.version===s.version && state.code===s.code)return;
    const changed=state?.mode!==s.mode;
    if(changed){
      if(state){
        stopEffect();
        cover();
        for(const id of ['spyMenu','roundLog','toolMenu'])if($(id).open)$(id).close();
        $('table').insertBefore($('invite'),$('members'));
        $('table').className='';
        names.clear();
        for(const id of ['spyMenuOpen','spyBoard'])$(id).hidden=true;
        for(const id of ['roomTitle','members','roomStatus','codeLabel'])$(id).hidden=false;
      }
      $('switchGame').open=false;
      $('gameOptions').replaceChildren();
      if(s.you===-1){
        for(const target of ['party','choice','spy']){
          if(target===s.mode)continue;
          $('gameOptions').append(actionButton(games[target].title,()=>{
            if(confirm('เปลี่ยนเป็น '+games[target].title+'? รอบเดิมจะสิ้นสุด คะแนนและประวัติจะถูกล้าง ทุกคนยังอยู่ห้องเดิม'))
              send('switchGame',false,{mode:target});
          }));
        }
      }
    }
    $('switchGame').hidden=s.you!==-1;
    if(s.mode!=='spy' && (changed || state.hand.length!==s.hand.length))cover();
    const previous=state;
    state=s;
    $('home').hidden=true;
    $('online').hidden=false;
    $('entry').hidden=true;
    $('table').hidden=false;
    $('roomCode').textContent=s.code;
    $('roomTitle').textContent=games[s.mode].title;
    if(s.mode==='spy')return renderSpy(s);
    $('members').textContent=s.names.map((n,i)=>n+(i===s.you?' (คุณ)':'')+(i===0&&!s.display?' ♛':'')).join('　·　');
    const waiting=s.phase==='waiting',playing=s.phase==='playing';
    $('table').classList.remove('waitingRoom');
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
    $('resetRoom').hidden=!host||s.phase==='waiting';
    $('begin').disabled=s.names.length<(s.display?1:2);
    $('begin').textContent=waiting?'เริ่มเกม':'เล่นอีกรอบ';
    $('take').hidden=!!s.display||!playing||s.turn!==s.you;
    $('mine').hidden=waiting||!!s.display;
    renderDisplay(s,changed?null:previous);
    $('peek').disabled=!s.hand.length;
    $('personal').textContent='ไพ่ของฉัน · '+s.hand.length+' ใบ';
  }
  function fillLog(){
    if(state.mode==='spy'){
      $('logTitle').textContent='ประวัติรอบ';
      const list=$('logCards');
      list.replaceChildren();
      if(!state.history.length)list.textContent='ยังไม่มีรอบที่จบแล้ว';
      for(const result of state.history){
        const row=document.createElement('li');
        row.textContent='รอบ '+result.roundId+' · '+resultText(state,result);
        row.append(document.createElement('br'),Object.entries(result.points)
          .map(([id,n])=>(names.get(id)??id)+' +'+n).join(' · '));
        list.prepend(row);
      }
      return;
    }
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
  $('roomRules').onclick=()=>{
    if(state?.mode==='spy')modal('<h2>เกมตายสปายฟอล</h2><p>พลเรือนรู้สถานที่ สายลับต้องเนียน ถามตอบกันเองในวงได้เลย</p><p>ระหว่างถามตอบกล่าวหาได้คนละครั้ง และทุกคนยกเว้นผู้ถูกกล่าวหาลงเสียงพร้อมกันภายใน 30 วินาที ต้องเห็นด้วยทุกเสียง สายลับทายสถานที่ได้ครั้งเดียวทั้งช่วงถามตอบและช่วงโหวตรวม</p><p>เมื่อหมดเวลาถามตอบ ทุกคนโหวตผู้ต้องสงสัยหรืองดออกเสียงพร้อมกันภายใน 30 วินาที ผู้ได้คะแนนสูงสุดถูกกล่าวหา คะแนนเสมอหรือไม่มีคะแนนให้สายลับรอด จับถูกพลเรือนได้ 1 แต้ม ผู้กล่าวหาได้ 2 แทน สายลับทายผิดพลเรือนได้คนละ 1 ทายถูกหรือจับผิดคนสายลับได้ 4 รอดจนจบได้ 2</p>');
    else if(state)modal(games[state.mode].rules);
  };
  $('spyStartTimer').onclick=()=>send('spyStartTimer');
  $('resetRoom').onclick=()=>{
    if(confirm('รีเซ็ตเกมและกลับห้องรอ? คะแนน/ไพ่ของรอบนี้จะถูกล้าง'))send('reset');
  };
  $('spyCancel').onclick=()=>{
    if(confirm('ยกเลิกรอบนี้โดยไม่คิดคะแนน?')){
      $('spyMenu').close();
      send('spyCancel');
    }
  };
  $('roundLog').onclose=()=>$('logCards').replaceChildren();
  function exit(){
    if($('toolMenu').open)$('toolMenu').close();
    if(state?.mode==='spy'){
      $('spyMenu').close();
      $('spyMenuOpen').hidden=true;
      $('table').insertBefore($('invite'),$('members'));
      names.clear();
      $('table').className='';
      $('spyBoard').hidden=true;
      $('spyMinutes').value='8';
      for(const id of ['members','roomStatus','codeLabel'])$(id).hidden=false;
    }
    if($('roundLog').open)$('roundLog').close();
    stopEffect();
    roomMusicUI.clear();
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
  async function send(action,display=false,fields={}){
    if(action!=='state')$('spyRetry').textContent='';
    if(busy){
      if(busy==='state' && action!=='state' && !queued)queued={action,version:state?.version,display,fields};
      return;
    }
    if(location.protocol==='file:'){
      message.textContent='บน Mac ให้ดับเบิลคลิก Start-Cradzaza.command ในโฟลเดอร์เกม แล้วเล่นผ่านหน้าเว็บที่เปิดขึ้น';
      return;
    }
    busy=action;
    try{
      const payload=session?{...session,musicRevision:roomMusicUI.revision,version:state?.version}:{mode,display,name:$('nickname').value,code:$('joinCode').value.trim().toUpperCase()};
      if(state?.mode==='spy'){
        payload.roundId=state.roundId;
        if(action==='start'){
          payload.durationMinutes=Number($('spyMinutes').value);
          payload.voteMinutes=Number($('spyVoteMinutes').value);
        }
      }
      const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...payload,...fields,action}),signal:AbortSignal.timeout(8000)});
      const result=await response.json();
      if(!response.ok){
        if(response.status===403 && ['state','leave'].includes(action)){
          exit();alert(result.error);return;
        }
        if(response.status===409 && state?.mode==='spy'){
          $('spyRetry').textContent='สถานะห้องเปลี่ยน คำสั่งยังไม่สำเร็จ กรุณาตรวจคิวแล้วลองใหม่';
          queued={action:'state',version:state.version};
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
      if(pending && session && pending.version===state?.version)send(pending.action,pending.display,pending.fields);
      else if(pending && state?.mode==='spy' && state.private)
        $('spyRetry').textContent='สถานะห้องเปลี่ยน คำสั่งยังไม่สำเร็จ กรุณาตรวจคิวแล้วลองใหม่';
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
  $('depart').onclick=()=>{
    const prompt=state?.you===-1?'ปิดห้องสำหรับทุกคน?':state?.mode!=='spy'?'ออกจากห้องและทิ้งไพ่ของคุณ?':
      state.private?'ออกจากห้องและยกเลิกรอบนี้สำหรับทุกคน?':'ออกจากห้อง?';
    if(confirm(prompt))send('leave');
  };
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
