(() => {
  const game=window.games.potion, el=id=>document.getElementById(id);
  const board=el('potionBoard'), options=el('potionOptions'), confirm=el('brewConfirm');
  const splash=board.querySelector('.brewSplash');
  for(let i=0;i<16;i++){
    const drop=document.createElementNS('http://www.w3.org/2000/svg','use');
    drop.setAttribute('href',i%3?'#potBubble':'#potStar');
    drop.setAttribute('x',250);
    drop.setAttribute('y',103);
    const side=i%2?1:-1;
    drop.style.setProperty('--dx',side*(24+15*i)+'px');
    drop.style.setProperty('--dy',-(70+(i*37)%85)+'px');
    drop.style.setProperty('--lag',(i%5)*30+'ms');
    splash.append(drop);
  }
  let slot=-1,identity,timer;
  function node(tag,text){
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    return n;
  }
  function settings(s,save){
    options.hidden=s.phase!=='waiting'||s.you!==-1;
    if(options.hidden)return;
    const box=options.querySelector('div');
    if(!box.children.length){
      for(const [key,[label,...values]] of Object.entries(game.options)){
        const field=node('label',label),select=node('select');
        select.name=key;
        for(const value of values)select.add(new Option(value,value));
        select.onchange=()=>save({[key]:values[select.selectedIndex]});
        field.append(select);box.append(field);
      }
    }
    for(const input of box.querySelectorAll('select'))input.value=s.settings[input.name];
  }
  function description(r){
    const item=r.spell?game.spells[r.spell]:game.ingredients[r.value];
    const result=r.value?r.before+' + '+r.value+' = '+(r.before+r.value):r.before+' → '+r.after;
    return r.name+(r.auto?' · สุ่มเมื่อหมดเวลา':'')+' · '+item+' · '+result+' / '+r.limit+(r.exploded?' 💥 1 ช็อต':'');
  }
  function close(){
    board.classList.remove('brewDisplay','showTools');
    clearInterval(timer);identity=null;board.hidden=options.hidden=true;
    el('brewHand').replaceChildren();confirm.onclick=null;
    el('brewHistory').open=options.open=false;
  }
  function update(s,send,save){
    clearInterval(timer);
    if(s.phase==='waiting'){
      if(!board.hidden)close();
      settings(s,save);
      return;
    }
    options.hidden=true;
    board.hidden=false;
    const key=[s.code,s.roundId,s.turn,s.stage].join('/');
    if(identity!==key){slot=-1;identity=key}
    const me=s.players.find(p=>p.id===s.you),actor=s.players.find(p=>p.id===s.actor);
    const cards=s.private?.cards||[],done=s.phase==='finished',choosing=s.stage==='choose';
    const last=s.log[0],clock=el('brewClock'),message=el('brewMessage');
    const exploded=done&&last?.exploded;
    const display=s.you===-1;
    board.classList.toggle('brewDisplay',display);
    if(!display||done)board.classList.remove('showTools');
    el('brewToolsToggle').hidden=!display||done;
    el('brewToolsToggle').onclick=()=>board.classList.toggle('showTools');
    el('brewTitle').textContent=display&&!done?'ตาของ '+(actor?.name??last.name):done&&!exploded?'สรุปยอดช็อต':choosing?
      (s.actor===s.you?'ถึงตาคุณ!':'ตาของ '+actor.name):
      last.exploded?'💥 '+last.name+' รับ 1 ช็อต':last.auto?'หมดเวลา · สุ่มไพ่':'ผลการปรุง';
    board.classList.toggle('exploded',!!exploded);
    clock.hidden=display||!choosing;
    const until=performance.now()+s.deadline-s.serverNow;
    if(choosing&&!display){
      const countdown=()=>{
        clock.textContent='⏳ '+Math.max(0,Math.ceil((until-performance.now())/1000))+' วิ';
      };
      countdown();timer=setInterval(countdown,250);
    } else clock.textContent='';
    el('brewPlayers').replaceChildren(...s.players.map(p=>{
      const row=node('span',(choosing&&p.id===s.actor?'▶ ':'')+p.name+(p.id===s.you?' (คุณ)':'')+' · '+
        (p.shots==null?'รอเกมหน้า':p.shots+' ช็อต'));
      if(p.id===s.you)row.className='brewMe';
      return row;
    }));
    const history=el('brewHistory');
    history.hidden=display&&(!done||!!exploded);
    if(history.dataset.phase!==s.phase){
      history.open=done&&!exploded;
      history.dataset.phase=s.phase;
    }
    el('brewLog').replaceChildren(...s.log.map(r=>node('p','เกม '+r.gameNumber+' · ตา '+r.turn+' · '+description(r))));
    const pot=el('brewPot'),hand=el('brewHand');
    const margin=s.limit-s.level;
    pot.style.setProperty('--surface',(356-171*Math.min(1,s.level/s.limit))+'px');
    pot.classList.toggle('warming',margin>2&&s.level/s.limit>=.6);
    pot.classList.toggle('danger',margin<=2);
    pot.classList.toggle('brewing',!choosing&&!done);
    el('brewLevel').textContent=s.level+' / '+s.limit;
    el('brewMargin').textContent=margin<0?'':margin?'เติมได้อีก '+margin:'เต็มแล้ว';
    function select(){
      const card=cards[slot];
      Array.from(hand.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(slot===i)));
      confirm.disabled=!card;
    }
    if(!cards.length||hand.dataset.key!==key||!hand.children.length){
      hand.dataset.key=key;
      hand.replaceChildren(...cards.map((c,i)=>{
        const b=node('button'),label=c.spell?game.spells[c.spell]:game.ingredients[c.value];
        b.style.setProperty('--ink',c.spell?'#ffe1a0':c.value>=5?'#ff8696':'#92ebdf');
        const [icon,name]=label.split(' ');
        b.append(node('span',icon),node('strong',c.spell?({heal:'−4',clear:'→ 0',wild:'+1–8'})[c.spell]:'+'+c.value),
          node('small',name));
        b.onclick=()=>{slot=i;select()};
        return b;
      }));
    }
    confirm.hidden=!cards.length;
    confirm.onclick=()=>send('brew',false,{slot,turn:s.turn,roundId:s.roundId});
    message.textContent=done?'':choosing?(me?.shots===null?'รอเกมหน้า':''):
      last.name+' · '+(last.spell?game.spells[last.spell]:'+'+last.value);
    message.hidden=display;
    select();
  }
  window.PotionUI={update,close};
})();
