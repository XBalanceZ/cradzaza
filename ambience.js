// Each bar has a bass note and three chord tones (MIDI pitches).
const ambience=(()=>{
  const themes={
    // Jingle Bells refrain, in eighth notes. Zero lets the previous bell ring.
    party:{bpm:112,
      bars:[[48,60,64,67],[48,60,64,67],[41,60,65,69],[43,59,62,67],
            [48,60,64,67],[48,60,64,67],[41,60,65,69],[48,60,64,67]],
      melody:[
        76,76,76,0,76,76,76,0, 76,79,72,74,76,0,0,0,
        77,77,77,77,77,76,76,76, 76,74,74,76,74,0,79,0,
        76,76,76,0,76,76,76,0, 76,79,72,74,76,0,0,0,
        77,77,77,77,77,76,76,76, 79,79,77,74,72,0,0,0
      ]},
    choice:{bpm:76,bars:[[50,62,66,69],[47,62,66,71],[43,59,62,69],[45,61,64,69]],
      pattern:[1,0,0,2,0,3,0,0],wave:'sine',decay:1.6},
    spy:{bpm:92,bars:[[40,55,59,62],[41,57,60,64],[40,55,59,64],[35,54,57,63]],
      pattern:[0,1,0,0,2,0,3,1],wave:'triangle',decay:.3},
    // Short, offbeat plucks over a quiet bass, independent of secret actions.
    mouse:{bpm:84,wave:'triangle',decay:.24,
      bars:[[45,60,64,69],[40,59,64,67],[41,60,65,69],[40,59,64,68],
        [45,60,64,69],[43,59,62,67],[38,57,62,65],[40,59,64,68]],
      pattern:[0,1,2,0,0,3,0,2, 0,1,0,0,2,0,1,0,
               0,0,2,3,0,1,0,0, 2,0,1,0,0,0,0,0]},
    undercover:{bpm:68,bars:[[38,57,62,65],[34,53,57,62],[43,55,58,62],[45,55,61,64]],
      pattern:[0,0,3,0,0,1,0,2],wave:'sine',decay:1.25},
    // Breezy minimalist major-9th chords for sunlit 3D golf
    golf:{bpm:82,bars:[[48,64,67,74],[45,60,64,71],[41,60,64,69],[43,59,62,69]],
      pattern:[1,0,2,0,3,0,2,0],wave:'sine',decay:1.45}
  };
  themes.ranks=themes.choice;
  let context,bus,timer,mode,active,custom,enabled=true,queued=false;
  const buttons=document.querySelectorAll('.mute');
  const retry=document.getElementById('sumoAudioRetry');
  let failed=false;
  function audioStatus(){
    if(!retry)return;
    retry.hidden=active!=='sumo'||(!failed&&context?.state==='running');
    retry.textContent=failed?'♫ ลองเล่นเพลงอีกครั้ง':'♫ แตะเปิดเสียง';
  }
  function unlock(){
    const AudioEngine=window.AudioContext||window.webkitAudioContext;
    if(!AudioEngine||!enabled)return;
    if(!context){
      context=new AudioEngine();
      context.addEventListener?.('statechange',audioStatus);
    }
    if(context.state!=='running')context.resume().then(audioStatus,audioStatus);
  }
  // A restored tab may need a fresh user gesture before audio can resume.
  document.addEventListener('click',()=>{
    if(active&&context?.state!=='running')unlock();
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
  const musicGain=3;
  const voice=document.getElementById('mouseVoice');
  function announcing(){
    return voice&&!voice.paused&&!voice.ended&&!voice.error;
  }
  function musicLevel(){
    return active==='mouse'&&announcing() ? .10 : musicGain;
  }
  function mixVoice(){
    if(active!=='mouse'||!bus)return;
    bus.gain.setTargetAtTime(musicLevel(),context.currentTime,announcing() ? .025 : .35);
  }
  for(const event of ['play','pause','ended','emptied','error'])voice?.addEventListener(event,mixVoice);
  function synth(theme){
    if(!context||!theme)return;
    bus=context.createGain();
    bus.gain.value=musicLevel();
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
        if(theme.melody){
          const pitch=theme.melody[index%theme.melody.length];
          if(pitch){
            note(pitch,next,step*4,.042,'sine',.008);
            note(pitch+12,next,step*2,.011,'sine',.004);
            note(pitch+28,next,step,.004,'sine',.003);
          }
          if(beat===2||beat===6){
            for(const tone of chord.slice(1))note(tone,next,step*1.5,.014,'triangle');
          }
        }else{
          const part=theme.pattern[index%theme.pattern.length];
          if(part)note(chord[part]+(bar%8>=4&&beat===2?12:0),next,theme.decay,.04,theme.wave);
        }
        next+=step;
        index++;
      }
    }
    schedule();
    timer=setInterval(schedule,150);
  }
  let sunset, sumoSource, playback=0;
  if(retry)retry.onclick=()=>{
    if(active!=='sumo')return;
    unlock();
    if(failed)playSumo(++playback);
  };
  async function playSumo(ticket){
    failed=false;
    audioStatus();
    if(!context)return;
    try{
      sunset??=fetch('/audio/sumo/sunset.m4a').then(response=>{
        if(!response.ok)throw Error('โหลดเพลง Sumo Party ไม่สำเร็จ');
        return response.arrayBuffer();
      }).then(data=>context.decodeAudioData(data));
      const buffer=await sunset;
      if(ticket!==playback)return;
      bus=context.createGain();
      bus.gain.value=0;
      bus.gain.setTargetAtTime(.52,context.currentTime,.15);
      bus.connect(context.destination);
      sumoSource=context.createBufferSource();
      sumoSource.buffer=buffer;
      sumoSource.loop=true;
      sumoSource.connect(bus);
      sumoSource.start();
      audioStatus();
    }catch(error){
      sunset=null;
      if(ticket!==playback)return;
      failed=true;
      audioStatus();
      console.warn('Sumo Party',error);
    }
  }
  function refresh(){
    for(const button of buttons)button.textContent=enabled?'ปิดเพลงบรรยากาศ':'เปิดเพลงบรรยากาศ';
    const target=enabled&&!queued?mode:null;
    if(target===active)return;
    active=target;
    playback++;
    audioStatus();
    if(sumoSource){
      sumoSource.stop(context.currentTime+.24);
      sumoSource=null;
    }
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
    if(target==='sumo')return playSumo(playback);
    if(CUSTOM_BGM_URL&&target.startsWith('local:')){
      custom??=Object.assign(new Audio(CUSTOM_BGM_URL),{loop:true,volume:.8});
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
  return {unlock,setMode,
    get enabled(){return enabled},
    setEnabled(value){
      if(enabled===!!value)return;
      enabled=!!value;
      refresh();
    },
    queuePlaying(value){
      if(queued===value)return;
      queued=value;
      refresh();
    }};
})();
