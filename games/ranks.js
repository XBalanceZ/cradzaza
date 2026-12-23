(()=>{
  const actions=[
    ['A','โดนเดี่ยว','คนจั่วโดนคนเดียว'],
    ['2','ชวนอีกหนึ่ง','คนจั่วเลือกเพื่อนมาโดนด้วย 1 คน'],
    ['3','ชวนอีกสอง','คนจั่วเลือกเพื่อนมาโดนด้วย 2 คน'],
    ['4','ทางซ้าย','เพื่อนทางซ้ายของคนจั่วโดน'],
    ['5','ยกวง','ทุกคนโดนพร้อมกัน'],
    ['6','ทางขวา','เพื่อนทางขวาของคนจั่วโดน'],
    ['7','ดวลปอด','ลากเสียงแข่งกัน คนแพ้ผูกผ้าพันคอ ถ้าแพ้ซ้ำตอนจั่ว 7 ครั้งถัดไป ให้ทำตามกติกาบัดดี้'],
    ['8','พักผ่อน','คนจั่วปลอดภัยรอบนี้'],
    ['9','มินิเกม','เปิดการ์ดมินิเกมหรือเล่นเกมที่วงเลือก ใครแพ้โดน'],
    ['10','โปะแป้ง','ใช้แป้งโปะหน้า'],
    ['J','จับหน้า','คนจั่วจับหน้าตัวเอง ทุกคนทำตาม ใครช้าที่สุดโดน'],
    ['Q','แหม่มเพื่อนไม่คบ','ห้ามคุย สบตา หรือตอบคำถามคนที่จั่ว Q ใครเผลอโดน'],
    ['K','กฎเหล็ก','ทำตามกฎพิเศษที่ตกลงกันไว้ก่อนเริ่มเกม']
  ];
  const suits=[['♠','โพดำ'],['♥','โพแดง'],['♦','ข้าวหลามตัด'],['♣','ดอกจิก']];
  const cards=suits.flatMap(([suit,label])=>actions.map(([rank,title,t])=>({
    rank,suit,label,title,n:rank+suit+' · '+title,t,y:suit==='♥'||suit==='♦'
  })));
  const game={
    title:'ไพ่สั่งวง',intro:'ใครจะโดนใบต่อไป?',cards,
    faceArt,
    specialRanks:['J','Q','K'],
    deckCounts:[1,2,3,4],
    packIds(count){
      return Array.from({length:count*cards.length},(_,i)=>i%cards.length);
    },
    kind:c=>c.rank+' '+c.label,
    hint:()=> 'ทำภารกิจเสร็จแล้วส่งต่อ',
    summary:drawn=>'เปิดครบ '+drawn.length+' ใบ · '+drawn.length/cards.length+' สำรับ',
    rules:`<p>ก่อนเริ่ม ตกลงกันว่า “โดน” ต้องทำอะไร กำหนดกติกาบัดดี้และกฎเหล็กของ K แล้วเลือกจำนวนสำรับ</p>
      <p>สำรับละ 52 ใบ ไม่มีโจ๊กเกอร์ ถ้าเล่นเกิน 7 คน แนะนำ 2 สำรับ ผลัดกันจั่วคนละใบ ทำตามหน้าไพ่แล้วส่งต่อจนหมดกอง ดอกไพ่ไม่มีผลต่อคำสั่ง</p>
      <div class="guideRoles pair">${actions.map(([rank,title,t],i)=>
        '<div class="'+(i%2?'mint':'gold')+'"><h3>'+rank+' · '+title+'</h3><p>'+t+'</p></div>'
      ).join('')}</div>`
  };
  // Coordinates are in the 100 × 136 print area of a face-up card.
  const shapes={
    '♥':'M0 10C-3 6-10 1-10-4C-10-11-3-12 0-6C3-12 10-11 10-4C10 1 3 6 0 10',
    '♦':'M0-11L8 0 0 11-8 0Z',
    '♠':'M0-11C-2-7-10-2-10 3C-10 9-3 9-1 5Q-1 9-4 10H4Q1 9 1 5C3 9 10 9 10 3C10-2 2-7 0-11',
    '♣':'M-1 5C-9 12-15-2-5-3H-3A5.4 5.4 0 1 1 3-3H5C15-2 9 12 1 5Q1 9 4 10H-4Q-1 9-1 5'
  };
  function pips(rank,stamp){
    if(rank==='A')return stamp(50,43,2.6);
    const n=Number(rank);
    const rows=n>=9?[15,34,52,71]:n>=6?[15,43,71]:[15,71];
    let art='';
    for(const y of rows)for(const x of n<4?[50]:[32,68])art+=stamp(x,y,.8);
    if([3,5,9].includes(n))art+=stamp(50,43,.8);
    if(n===7||n===8)art+=stamp(50,29,.8);
    if(n===8)art+=stamp(50,57,.8);
    if(n===10)art+=stamp(50,24,.8)+stamp(50,62,.8);
    return art;
  }
  function court(rank,stamp){
    const hat=rank==='J'
      ? '<path fill="#c32436" d="M36 13Q35 2 58 5L66 11L58 14Z"/><path fill="#efbc48" d="M58 9Q61-1 69 4L60 11Z"/>'
      : '<path fill="#efbc48" d="M38 14L34 4L43 9L48 2L54 9L63 4L58 14Z"/><path fill="#c32436" d="M45 10L48 6L51 10L48 13Z"/>';
    const half=`<g stroke="#18223a" stroke-width=".85" stroke-linejoin="round">
      <path fill="#183963" d="M22 43V36L45 28H57L78 35V43Z"/>
      <path fill="#be2034" d="M24 43L41 31L57 43ZM61 31L74 36L69 43Z"/>
      <path fill="none" stroke="#efbc48" stroke-width="2" d="M29 43L41 35L52 43M56 31L65 43M70 43L75 37"/>
      <path fill="#efbc48" d="M38 14Q30 19 35 23Q28 30 38 34L47 29L58 34Q68 33 63 25Q68 21 57 13Z"/>
      <path fill="#fff0cf" d="M40 13H57V24L51 31H45L40 25Z"/>
      <path fill="none" d="M41 19L46 18L45 23H48M50 18L55 19M43 20H45M51 20H53M46 26H51"/>
      ${rank==='K'?'<path fill="#152443" d="M40 21L45 27H51L57 21V31L48 38L40 31Z"/>':''}
      ${hat}</g>${stamp(28,16,.45)}`;
    return '<rect x="22" y="1" width="56" height="84" fill="none" stroke="#18223a" stroke-width=".6"/>'+half+'<g transform="rotate(180 50 43)">'+half+'</g>';
  }
  function faceArt({rank,suit}){
    const stamp=(x,y,size)=>`<path transform="translate(${x} ${y}) scale(${size}) rotate(${y>43?180:0})" d="${shapes[suit]}"/>`;
    const corner=`<text x="10" y="16" text-anchor="middle" font-family="Times New Roman,serif" font-size="${rank==='10'?13:16}" font-weight="bold">${rank}</text>${stamp(10,26,.54)}`;
    return `<svg aria-hidden="true" fill="currentColor" viewBox="0 0 100 136">${corner}<g transform="rotate(180 50 68)">${corner}</g>
      <g transform="translate(0 4)">${'JQK'.includes(rank)?court(rank,stamp):pips(rank,stamp)}</g></svg>`;
  }
  if(typeof module!=='undefined' && module.exports)module.exports=game;
  else (window.games??={}).ranks=game;
})();
