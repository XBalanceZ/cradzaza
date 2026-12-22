// Each bar has a bass note and three chord tones (MIDI pitches).
const ambience=(()=>{
  const themes={
    party:{bpm:106,bars:[[48,64,67,72],[45,60,64,69],[41,60,65,69],[43,59,62,67]],
      pattern:[1,0,2,3,0,2,1,0],wave:'triangle',decay:.44},
    choice:{bpm:76,bars:[[50,62,66,69],[47,62,66,71],[43,59,62,69],[45,61,64,69]],
      pattern:[1,0,0,2,0,3,0,0],wave:'sine',decay:1.6},
    spy:{bpm:92,bars:[[40,55,59,62],[41,57,60,64],[40,55,59,64],[35,54,57,63]],
      pattern:[0,1,0,0,2,0,3,1],wave:'triangle',decay:.3},
    undercover:{bpm:68,bars:[[38,57,62,65],[34,53,57,62],[43,55,58,62],[45,55,61,64]],
      pattern:[0,0,3,0,0,1,0,2],wave:'sine',decay:1.25}
  };
  let context,bus,timer,mode,active,custom,enabled=true,queued=false;
  const buttons=document.querySelectorAll('.mute');
  function unlock(){
    const AudioEngine=window.AudioContext||window.webkitAudioContext;
    if(!AudioEngine||!enabled)return;
    context??=new AudioEngine();
    if(context.state!=='running')context.resume().catch(()=>{});
  }
  // A restored tab may need a fresh user gesture before audio can resume.
  document.addEventListener('click',()=>{
    if(active&&context?.state==='suspended')unlock();
  });
  function note(pitch,time,length,volume,wave,attack=.015){
    const tone=context.createOscillator(),env=context.createGain();
    tone.type=wave;
    tone.frequency.value=440*2**((pitch-69)/12);
    env.gain.setValueAtTime(0,time);
    env.gain.linearRampToValueAtTime(volume,time+attack);
    env.gain.exponentialRampToValueAtTime(.0001,time+length);
    tone.connect(env).connect(bus);
    tone.start(time);
    tone.stop(time+length);
  }
  function synth(theme){
    if(!context)return;
    bus=context.createGain();
    bus.connect(context.destination);
    const step=30/theme.bpm;
    let next=context.currentTime+.05,index=0;
    function schedule(){
      next=Math.max(next,context.currentTime);
      while(next<context.currentTime+.4){
        const beat=index%8,bar=Math.floor(index/8);
        const chord=theme.bars[bar%theme.bars.length];
        if(!beat){
          for(const pitch of chord.slice(1))note(pitch-12,next,step*9,.025,'sine',step);
        }
        if(!beat||beat===4)note(chord[0],next,step*3,.07,'sine');
        const part=theme.pattern[beat];
        if(part)note(chord[part]+(bar%8>=4&&beat===2?12:0),next,theme.decay,.04,theme.wave);
        next+=step;
        index++;
      }
    }
    schedule();
    timer=setInterval(schedule,150);
  }
  function refresh(){
    for(const button of buttons)button.textContent=enabled?'ปิดเพลงบรรยากาศ':'เปิดเพลงบรรยากาศ';
    const target=enabled&&!queued?mode:null;
    if(target===active)return;
    active=target;
    clearInterval(timer);
    if(bus){
      const old=bus;
      old.gain.setTargetAtTime(0,context.currentTime,.04);
      setTimeout(()=>old.disconnect(),250);
      bus=null;
    }
    custom?.pause();
    if(!target)return;
    unlock();
    if(CUSTOM_BGM_URL&&target.startsWith('local:')){
      custom??=Object.assign(new Audio(CUSTOM_BGM_URL),{loop:true,volume:.4});
      custom.play().catch(error=>{
        if(active===target&&error.name!=='AbortError')synth(themes[target.slice(6)]);
      });
    }else synth(themes[target.replace(/^local:/,'')]);
  }
  for(const button of buttons)button.onclick=()=>{
    enabled=!enabled;
    refresh();
  };
  function setMode(value){
    if(mode===value)return;
    mode=value;
    refresh();
  }
  addEventListener('pagehide',()=>setMode(null));
  return {unlock,setMode,queuePlaying(value){
    if(queued===value)return;
    queued=value;
    refresh();
  }};
})();
