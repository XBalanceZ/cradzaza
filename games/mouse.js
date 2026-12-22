(()=>{
  const game={
    title:'หนูจดหมาย',
    rules:'<h2>หนูจดหมาย</h2><p>หลับตาแล้วฟังจอกลาง เมื่อถึงเวลาของตัวเองให้ลืมตา ช่วงละ 10 วินาที เมื่อถึงช่วงถัดไปให้หลับตาอีกครั้ง ตอนเช้าทุกคนลืมตาพร้อมกัน</p>'
  };
  if(typeof module!=='undefined' && module.exports)module.exports=game;
  else (window.games??={}).mouse=game;
})();
