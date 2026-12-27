// Queue updates are independent of game versions and turn changes.
window.roomMusicUI=(()=>{
  let session,host,canControl,revision,track,player,remotePlaying=false,remoteAmbience=true;
  const message=$('musicMessage');
  const toggle=$('playTrack'),queue=$('musicQueue');
  function playback(label,disabled=false){
    if(video && !disabled)queue.classList.toggle('withVideo',label==='พักเพลง'||label==='เล่นเพลง');
    if(host)ambience.queuePlaying(label==='พักเพลง');
    toggle.title=label;
    toggle.setAttribute('aria-label',label);
    toggle.classList.toggle('playing',label==='พักเพลง');
    toggle.disabled=disabled||!track;
  }
  let video,loading=false;
  const badge=$('musicLabel');
  function expand(open){
    queue.classList.toggle('expanded',open);
    badge.setAttribute('aria-expanded',String(open));
  }
  badge.onclick=()=>expand(!queue.classList.contains('expanded'));
  $('foldMusic').onclick=()=>{expand(false);badge.focus()};
  document.addEventListener('pointerdown',e=>{
    if(!queue.contains(e.target))expand(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&queue.classList.contains('expanded'))$('foldMusic').click();
  });
  function playVideo(){
    if(!host||!track?.videoId)return;
    if(video){video.playVideo?.();return}
    playback('กำลังโหลด…',true);
    if(!window.YT?.Player){
      if(loading)return;
      loading=true;
      const script=document.createElement('script');
      script.src='https://www.youtube.com/iframe_api';
      window.onYouTubeIframeAPIReady=()=>{
        loading=false;
        if(track?.videoId){playback('เล่นเพลง');playVideo()}
      };
      script.onerror=()=>{
        loading=false;
        if(track?.videoId){playback('ลองอีกครั้ง');message.textContent='โหลด YouTube ไม่ได้'}
      };
      document.head.append(script);
      return;
    }
    const mount=document.createElement('div'),key=track.key;
    queue.classList.add('withVideo');
    $('youtubePlayer').replaceChildren(mount);
    message.textContent='';
    video=new YT.Player(mount,{
      videoId:track.videoId,width:'100%',height:200,
      playerVars:{playsinline:1,origin:location.origin},
      events:{
        onReady:e=>{
          if(video!==e.target)return;
          playback('เล่นเพลง');
          e.target.playVideo();
        },
        onStateChange:e=>{
          if(video!==e.target)return;
          if(e.data===YT.PlayerState.PLAYING){
            message.textContent='';
            playback('พักเพลง');
          }
          if(e.data===YT.PlayerState.PAUSED)playback('เล่นต่อ');
          if(e.data===YT.PlayerState.ENDED)send('skipTrack',{key});
        },
        onAutoplayBlocked:e=>{if(video===e.target)message.textContent='แตะเล่นในตัวเล่น YouTube'},
        onError:e=>{
          if(video!==e.target)return;
          message.textContent='YouTube เล่นไม่ได้ ('+e.data+') ลองข้ามเพลง';
          playback('เล่นไม่ได้',true);
        }
      }
    });
  }
  function closePlayer(){
    const previous=video;
    video=null;
    previous?.destroy();
    queue.classList.remove('withVideo');
    $('youtubePlayer').replaceChildren();
    const old=player;
    player=null;
    if(old){
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    playback('เล่นเพลง');
  }
  window.addEventListener('pagehide',closePlayer);
  async function play(){
    if(!host||!track)return;
    message.textContent='';
    if(track.videoId)return playVideo();
    if(!player){
      const audio=player=new Audio();
      const key=track.key;
      audio.onended=()=>{if(player===audio)send('skipTrack',{key})};
      audio.onpause=()=>{if(player===audio)playback('เล่นต่อ')};
      audio.onplaying=()=>{if(player===audio)playback('พักเพลง')};
      audio.onerror=()=>{
        if(player!==audio)return;
        closePlayer();
        message.textContent='เปิดไฟล์เสียงไม่ได้ ตรวจลิงก์หรือข้ามเพลง';
      };
      audio.src=track.url;
    }
    const current=player;
    try{await current.play()}
    catch(error){
      if(player!==current||error.name==='AbortError')return;
      closePlayer();
      message.textContent=error.name==='NotAllowedError'?'แตะเล่นเพลงอีกครั้ง':'เปิดไฟล์เสียงไม่ได้ ตรวจลิงก์หรือข้ามเพลง';
    }
  }
  function syncRemoteMusic(list,canGoBack){
    const title=list[0]?.title||'';
    if($('remoteTrack'))$('remoteTrack').textContent=title?'กำลังเล่น: '+title:'ยังไม่มีเพลงในคิว';
    if($('remotePrev'))$('remotePrev').disabled=!canGoBack||list.length>=50;
    if($('remoteSkip'))$('remoteSkip').disabled=!list.length;
    if($('remotePlay')){
      const isPlaying=remotePlaying&&list.length>0;
      $('remotePlay').disabled=!list.length;
      $('remotePlay').classList.toggle('playing',isPlaying);
      if($('remotePlayLabel'))$('remotePlayLabel').textContent=isPlaying?'พัก':'เล่น';
    }
    if($('remoteAmbience'))$('remoteAmbience').textContent=remoteAmbience?'ปิดเพลงบรรยากาศ':'เปิดเพลงบรรยากาศ';
  }
  function update(music){
    if(!music||music.revision<=revision)return;
    revision=music.revision;
    remotePlaying=!!music.playing;
    if(typeof music.ambienceEnabled==='boolean')remoteAmbience=music.ambienceEnabled;
    if(host)ambience.setEnabled(remoteAmbience);
    $('roomAmbience').textContent=remoteAmbience?'ปิดเพลงบรรยากาศ':'เปิดเพลงบรรยากาศ';
    const list=music.tracks;
    const title=list[0]?.title||'';
    const label=$('musicLabel');
    label.classList.toggle('vinyl',!host);
    label.textContent=host?'♫ '+list.length:'';
    if(host){
      const name=document.createElement('span');
      name.textContent=title||'เพิ่มเพลง';
      label.append(name);
    }
    $('musicControls').hidden=!host;
    $('previousTrack').disabled=!music.canGoBack||list.length>=50;
    $('skipTrack').disabled=!list.length;
    label.setAttribute('aria-label','คิวเพลง '+list.length+' เพลง '+title);
    $('currentTrack').textContent=title;
    $('currentTrack').hidden=!title;
    $('tracks').replaceChildren(...list.map(item=>{
      const row=document.createElement('li'),name=document.createElement('span');
      name.textContent=item.title;
      row.append(name,' · '+item.by);
      return row;
    }));
    syncRemoteMusic(list,music.canGoBack);
    const changed=track?.key!==list[0]?.key;
    if(!host){
      track=list[0];
      playback(remotePlaying && track?'พักเพลง':'เล่นเพลง');
      return;
    }
    if(changed){
      const continuing=(player && (!player.paused||player.ended)) ||
        (video && [YT.PlayerState.PLAYING,YT.PlayerState.ENDED].includes(video.getPlayerState?.()));
      track=list[0];
      closePlayer();
      message.textContent='';
      if((continuing || remotePlaying) && track)play();
      return;
    }
    if(!track)return;
    const isPlaying=(video && video.getPlayerState?.()===YT.PlayerState.PLAYING) || (player && !player.paused);
    if(remotePlaying && !isPlaying)play();
    else if(!remotePlaying && isPlaying){
      if(video)video.pauseVideo?.();
      else player?.pause();
    }
  }
  async function send(action,fields){
    const current=session;
    if(!current)return;
    message.textContent='';
    try{
      const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...current,action,...fields}),signal:AbortSignal.timeout(8000)});
      const result=await response.json();
      if(session!==current)return;
      if(!response.ok){message.textContent=result.error;return}
      update(result.music);
      if(action==='addTrack' && $('musicLink').value.trim()===fields.link)$('musicLink').value='';
    }catch{if(session===current)message.textContent='เชื่อมต่อไม่ได้ กรุณาตรวจคิวอีกครั้ง'}
  }
  $('musicForm').onsubmit=async e=>{
    e.preventDefault();
    const button=$('musicForm').querySelector('button');
    if(button.disabled)return;
    button.disabled=true;
    await send('addTrack',{link:$('musicLink').value.trim()});
    button.disabled=false;
  };
  toggle.onclick=()=>{
    if(!canControl||!track)return;
    if(host){
      const pausing=(video && video.getPlayerState?.()===YT.PlayerState.PLAYING) || (player && !player.paused);
      if(pausing){
        if(video)video.pauseVideo();
        else player.pause();
      }else play();
      send('setMusicPlayback',{playing:!pausing});
      return;
    }
    send('setMusicPlayback',{playing:!remotePlaying});
  };
  $('roomAmbience').onclick=()=>{
    if(!canControl)return;
    const next=!remoteAmbience;
    if(host){
      ambience.unlock();
      ambience.setEnabled(next);
    }
    send('setAmbience',{enabled:next});
  };
  $('previousTrack').onclick=()=>send('previousTrack',{musicRevision:revision});
  $('skipTrack').onclick=()=>{if(track)send('skipTrack',{key:track.key})};
  if($('remotePrev'))$('remotePrev').onclick=()=>$('previousTrack').click();
  if($('remotePlay'))$('remotePlay').onclick=()=>toggle.click();
  if($('remoteSkip'))$('remoteSkip').onclick=()=>$('skipTrack').click();
  if($('remoteAmbience'))$('remoteAmbience').onclick=()=>$('roomAmbience').click();
  return {
    get revision(){return revision},
    sync(s,current){
      const owner=s.display?s.you===-1:s.you===0;
      const playing=owner&&(s.phase==='playing'||s.mode==='sumo');
      const control=s.display && (s.you===-1 || !!s.isController);
      $('privateAmbience').hidden=!playing||s.display;
      $('roomAmbience').hidden=!(s.display && s.you===-1 && playing);
      ambience.setMode(playing?s.mode:null);
      $('roomMusic').hidden=!s.display;
      if(!s.display)return;
      session=current;
      host=s.you===-1;
      const controlChanged=canControl!==control;
      canControl=control;
      if(controlChanged){
        $('musicControls').hidden=!host;
        if(!host)playback(remotePlaying && track?'พักเพลง':'เล่นเพลง');
      }
      update(s.music);
    },
    clear(){
      ambience.setMode(null);
      session=track=revision=undefined;
      host=canControl=false;
      remotePlaying=false;
      remoteAmbience=true;
      closePlayer();
      $('roomMusic').hidden=true;
      expand(false);
      $('musicLink').value=message.textContent='';
      $('tracks').replaceChildren();
      syncRemoteMusic([],false);
    }
  };
})();
