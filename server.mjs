import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {randomBytes,randomInt} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

import {networkInterfaces} from 'node:os';
import QRCode from './vendor/QRCode/index.js';

function invitation(code,origin){
  const url=new URL('/',origin);
  requireThat(['https:','http:'].includes(url.protocol),'ที่อยู่เว็บไม่ถูกต้อง');
  if(['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(url.hostname)){
    const lan=Object.values(networkInterfaces()).flat().find(n=>!n.internal && n.family==='IPv4' &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(n.address));
    requireThat(lan,'เชื่อมต่อ Wi-Fi แล้วลองอีกครั้ง');
    url.hostname=lan.address;
  }
  url.hash='join='+code;
  const qr=new QRCode(0,0); // automatic version, medium error correction
  qr.addData(url.href);
  qr.make();
  return {url:url.href,rows:qr.modules.map(row=>row.map(Number).join(''))};
}

import ranks from './games/ranks.js';
import party from './games/party.js';
import choice from './games/choice.js';
import spy from './games/spy.js';
import {createSpyEngine} from './spy-engine.mjs';

import undercover from './games/undercover.js';
import {createUndercoverEngine} from './undercover-engine.mjs';

import {createMouseEngine} from './mouse-engine.mjs';
import mouse from './games/mouse.js';
import dm from './games/dm.js';
import dmGuide from './games/dm-guide.js';
import {createDmEngine,dmSettings} from './dm-engine.mjs';
import golf from './games/golf.js';
import {createGolfEngine} from './golf-engine.mjs';
import sumo from './games/sumo.js';
import {createSumoEngine} from './sumo-engine.mjs';
import rush from './games/rush.js';
import {createRushEngine} from './rush-engine.mjs';
import potion from './games/potion.js';
import {createPotionEngine,potionSettings} from './potion-engine.mjs';
const games={potion,rush,sumo,dm,party,choice,spy,undercover,mouse,ranks,golf};
const roomModes=new Set(Object.keys(games));
const engines={potion:createPotionEngine,rush:createRushEngine,sumo:createSumoEngine,dm:createDmEngine,mouse:createMouseEngine,spy:createSpyEngine,undercover:createUndercoverEngine,golf:createGolfEngine};
const controllerEngineActions=new Set(['start','reset','dmInvestigate','dmOpenVote','dmLeader','spyStartTimer','spyCancel','startClues','startVote','startNight','clueDone','golfNextHole']);
function defaultSettings(mode){
  switch(mode){
    case 'potion': return potionSettings();
    case 'dm': return {auto:true};
    case 'ranks': return {deckCount:1};
    case 'spy': return {durationMinutes:8,voteMinutes:0.5};
    case 'undercover': return {withWhite:false,clueSeconds:undercover.clueSeconds,voteSeconds:undercover.voteSeconds};
    case 'mouse': return {hourSeconds:mouse.durations[0],voteSeconds:mouse.defaultVoteSeconds,readerCount:null,sleepyCount:null,guardCount:0,accompliceLimit:1};
    case 'golf': return {courseId:'beginner',holeId:'h1',windMode:'auto',turnOrder:'furthest'};
    default: return {};
  }
}
function sanitizeSettings(mode,current,patch={}){
  if(mode==='potion')return potionSettings({...current,...patch});
  const next={...current};
  if(mode==='ranks'){
    if(patch.deckCount!==undefined){
      requireThat(ranks.deckCounts.includes(patch.deckCount),'เลือกจำนวนสำรับตั้งแต่ 1 ถึง 4');
      next.deckCount=patch.deckCount;
    }
  }else if(mode==='spy'){
    if(patch.durationMinutes!==undefined){
      requireThat(Number.isFinite(patch.durationMinutes) && patch.durationMinutes>=0.5 && patch.durationMinutes<=60,'เวลาถามตอบไม่ถูกต้อง');
      next.durationMinutes=patch.durationMinutes;
    }
    if(patch.voteMinutes!==undefined){
      requireThat(Number.isFinite(patch.voteMinutes) && patch.voteMinutes>=0.1 && patch.voteMinutes<=10,'เวลาโหวตรวมไม่ถูกต้อง');
      next.voteMinutes=patch.voteMinutes;
    }
  }else if(mode==='undercover'){
    if(patch.withWhite!==undefined){
      requireThat(typeof patch.withWhite==='boolean','ตัวเลือก Mr. White ไม่ถูกต้อง');
      next.withWhite=patch.withWhite;
    }
    if(patch.clueSeconds!==undefined){
      requireThat(Number.isInteger(patch.clueSeconds) && patch.clueSeconds>=1 && patch.clueSeconds<=300,'เวลาใบ้ไม่ถูกต้อง');
      next.clueSeconds=patch.clueSeconds;
    }
    if(patch.voteSeconds!==undefined){
      requireThat(Number.isInteger(patch.voteSeconds) && patch.voteSeconds>=1 && patch.voteSeconds<=300,'เวลาโหวตไม่ถูกต้อง');
      next.voteSeconds=patch.voteSeconds;
    }
  }else if(mode==='mouse'){
    if(patch.hourSeconds!==undefined){
      requireThat(mouse.durations.includes(patch.hourSeconds),'เวลาแต่ละช่วงไม่ถูกต้อง');
      next.hourSeconds=patch.hourSeconds;
    }
    if(patch.voteSeconds!==undefined){
      requireThat(mouse.voteDurations.includes(patch.voteSeconds),'เวลาโหวตไม่ถูกต้อง');
      next.voteSeconds=patch.voteSeconds;
    }
    for(const key of ['readerCount','sleepyCount']){
      if(patch[key]!==undefined){
        requireThat(patch[key]===null || (Number.isInteger(patch[key]) && patch[key]>=0 && patch[key]<=50),'จำนวนบทบาทไม่ถูกต้อง');
        next[key]=patch[key];
      }
    }
    for(const key of ['guardCount','accompliceLimit']){
      if(patch[key]!==undefined){
        requireThat(Number.isInteger(patch[key]) && patch[key]>=0 && patch[key]<=50,'จำนวนบทบาทไม่ถูกต้อง');
        next[key]=patch[key];
      }
    }
  }else if(mode==='golf'){
    if(patch.courseId!==undefined){
      requireThat(golf.courses.some(c=>c.id===patch.courseId),'คอร์สกอล์ฟไม่ถูกต้อง');
      next.courseId=patch.courseId;
    }
    if(patch.holeId!==undefined){
      requireThat(Boolean(golf.holeMap[patch.holeId]),'หลุมกอล์ฟไม่ถูกต้อง');
      next.holeId=patch.holeId;
    }
    if(patch.windMode!==undefined){
      requireThat(golf.windModes.some(w=>w.id===patch.windMode),'โหมดลมไม่ถูกต้อง');
      next.windMode=patch.windMode;
    }
    if(patch.turnOrder!==undefined){
      requireThat(golf.turnOrders.some(o=>o.id===patch.turnOrder),'รูปแบบลำดับคิวไม่ถูกต้อง');
      next.turnOrder=patch.turnOrder;
    }
  }
  return next;
}
function syncController(r){
  if(!r.screenToken)return;
  if(r.controllerToken && r.members.some(m=>m.token===r.controllerToken))return;
  const next=r.controllerAuto && r.members.length ? r.members[0].token : null;
  if(next!==r.controllerToken){
    r.controllerToken=next;
    r.settingsRevision=(r.settingsRevision??0)+1;
  }
}
function controllerName(r){
  if(!r.screenToken || !r.controllerToken)return null;
  return r.members.find(m=>m.token===r.controllerToken)?.name ?? null;
}
function mergeStartRequest(r,request){
  const merged={...request};
  if(r.settings){
    for(const [k,v] of Object.entries(r.settings)){
      if(!Object.hasOwn(merged,k) && v!==null)merged[k]=v;
    }
  }
  return merged;
}
const assets=new Map();
const spyImages=spy.locations.flatMap(location=>location.jobs.map(job=>job.id));
const potionArt='output/imagegen/potion/ingredients.webp';
assets.set('/'+potionArt,{type:'image/webp',source:new URL(potionArt,import.meta.url)});
const images=[
  'card-back.jpg',
  ...['cover','card-back','cheese','cheese-gone','thief','letter','villager','accomplice','sleepy','guard'].map(id=>'output/imagegen/mouse/'+id+'.png'),
  ...['cover','card-back','civilian','undercover','mr-white'].map(id=>'output/imagegen/undercover/'+id+'.png'),
  ...[...spyImages,'spy','card-back'].map(id=>'output/imagegen/spyfall/cropped/'+id+'.png')
];
for(const file of images){
  // Older open tabs may still request the original URL. Keep those files off the startup path.
  assets.set('/'+file,{type:file.endsWith('.jpg')?'image/jpeg':'image/png',source:new URL(file,import.meta.url)});
  const webp=file.replace(/\.(jpg|png)$/,'.webp');
  assets.set('/'+webp,{type:'image/webp',body:readFileSync(new URL(webp,import.meta.url))});
}
for(const id of ['cover','beginner','classic','pro','master','full12']){
  const file='output/imagegen/golf/'+id+'.webp';
  assets.set('/'+file,{type:'image/webp',body:readFileSync(new URL(file,import.meta.url))});
}
for(const file of ['cover','night','investigation']){
  const path='output/imagegen/dm/'+file+'.webp';
  assets.set('/'+path,{type:'image/webp',source:new URL(path,import.meta.url)});
}
for(const [id,name] of Object.entries({back:'back',civilian:'สามัญชน',...dm.roles})){
  assets.set('/output/imagegen/dm/roles/'+id+'.webp',{
    type:'image/webp',source:new URL('output/imagegen/dm/roles/'+name+'.webp',import.meta.url)
  });
}
const evidenceDir='output/imagegen/dm/evidence/';
const catalog=readFileSync(new URL(evidenceDir+'index.json',import.meta.url));
assets.set('/'+evidenceDir+'index.json',{type:'application/json',body:catalog});
for(const {id,src} of JSON.parse(catalog)){
  if(!/^E[0-9]{3}$/.test(id)||src!==evidenceDir+id+'.webp')throw Error('Invalid evidence path');
  assets.set('/'+src,{type:'image/webp',source:new URL(src,import.meta.url)});
}
for(const file of ['audio/sumo/sunset.m4a','games/dm-guide.js','dm-guide-ui.js',
  ...Object.keys(dmGuide).map(id=>'audio/dm/'+id+'.wav'),
  'docs/dm-04.html','index.html','styles.css','theme.css','app.js','ambience.js','music.js','online.js','golf-3d.js','golf-ui.js','sumo-ui.js','potion-ui.js','potion.css',
  ...['sleep','hour-1','hour-2','hour-3','hour-4','hour-5','hour-6','morning'].map(cue=>'audio/mouse/'+cue+'.m4a'),
  ...Object.keys(games).map(id=>'games/'+id+'.js')]){
  const type={js:'text/javascript',css:'text/css',html:'text/html',m4a:'audio/mp4',wav:'audio/wav'}[file.split('.').pop()];
  assets.set('/'+file,{type,body:readFileSync(new URL(file,import.meta.url))});
}
assets.set('/',assets.get('/index.html'));
const rooms=new Map();
const ttl=2*60*60*1000;
setInterval(()=>{
  for(const [code,r] of rooms) if(Date.now()-r.active>ttl) rooms.delete(code);
},60000).unref();

function requireThat(ok,message,status=400){
  if(!ok) throw Object.assign(new Error(message),{status});
}
function refill(r){
  if(!r.deck.length && r.extra){
    const pool=Array.from({length:games[r.mode].cards.length},(_,id)=>id);
    while(r.extra && pool.length){
      r.deck.push(pool.splice(randomInt(pool.length),1)[0]);
      r.extra--;
    }
  }
}
function parseTrack(link){
  try{
    const url=new URL(link);
    if(url.protocol!=='https:'||url.username||url.password)return;
    const host=url.hostname.replace(/^www\./,'');
    if(['youtu.be','youtube.com','m.youtube.com','music.youtube.com'].includes(host)){
      const videoId=host==='youtu.be'?url.pathname.slice(1).replace(/\/$/,''):
        url.pathname==='/watch'?url.searchParams.get('v'):
        url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)\/?$/)?.[1];
      if(!videoId||!/^[-_a-zA-Z0-9]{11}$/.test(videoId))return;
      return {videoId,title:'YouTube · '+videoId};
    }
    const file=decodeURIComponent(url.pathname.split('/').pop());
    if(!/\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(file))return;
    return {url:url.href,title:file.slice(0,file.lastIndexOf('.')).trim()||file};
  }catch{return}
}

function play(request,origin){
  let {action,code,token,name,mode,version,display}=request;
  let r=rooms.get(code), issued;
  if(action==='create'||action==='join'){
    const makeScreen=action==='create' && display===true;
    if(makeScreen){
      name='จอกลาง';
    }
    requireThat(typeof name==='string' && name.trim() && name.length<=20,'กรอกชื่อ 1–20 ตัวอักษร');
    name=name.trim();
    if(action==='create'){
      requireThat(rooms.size<1000,'ห้องเต็มแล้ว');
      requireThat(typeof mode==='string' && roomModes.has(mode),'เลือกเกมก่อน');
      requireThat(!engines[mode]||makeScreen,'เกมนี้ต้องสร้างจากจอกลาง');
      do code=randomBytes(4).toString('hex').toUpperCase();while(rooms.has(code));
      r=engines[mode] ? {mode,members:[],engine:engines[mode]({code})}
        : {mode,phase:'waiting',members:[],turn:0,version:0,deck:[],history:[]};
      if(makeScreen){
        r.music={revision:0,tracks:[],playing:false,ambienceEnabled:true};
        r.controllerToken=null;
        r.controllerAuto=true;
        r.settings=defaultSettings(mode);
        r.settingsRevision=0;
      }
      rooms.set(code,r);
    }else{
      requireThat(r && (r.screenToken || r.phase==='waiting'),'ไม่พบห้องหรือเกมเริ่มแล้ว');
    }
    requireThat(!r.members.some(m=>m.name===name),'ชื่อนี้ถูกใช้แล้ว');
    issued=token=randomBytes(32).toString('hex');
    if(makeScreen)r.screenToken=token;
    else if(r.engine)r.members.push({token,name,id:r.engine.join(name)});
    else {
      r.members.push({token,name,hand:[]});
      if(r.phase==='playing'){
        // Reserve enough turns to reach the new last seat, even during the final reveal.
        const needed=r.members.length-r.turn-(r.shown==null?0:1);
        r.extra=Math.max(r.extra,needed-r.deck.length);
        refill(r);
      }
    }
    syncController(r);
    if(!r.engine)r.version++;
  }
  const i=r?.members.findIndex(m=>m.token===token)??-1;
  const screen=!!r?.screenToken && token===r.screenToken;
  const isController=!!r?.screenToken && !screen && i>=0 && token===r.controllerToken;
  const canControl=screen || isController;
  const host=r?.screenToken?screen:i===0;
  requireThat(screen||i>=0,'ห้องหมดอายุหรือไม่มีสิทธิ์เข้าห้อง',403);
  if(!screen)r.members[i].seen=Date.now();
  if(['addTrack','skipTrack','previousTrack','setMusicPlayback','setAmbience'].includes(action)){
    requireThat(r.music,'ใช้ได้เฉพาะห้องจอกลาง',403);
    const music=r.music;
    if(action==='addTrack'){
      const audio=parseTrack(request.link);
      requireThat(audio,'วางลิงก์ YouTube หรือ HTTPS ของไฟล์เสียงโดยตรง');
      requireThat(music.tracks.length<50,'คิวเต็มแล้ว');
      music.tracks.push({key:music.revision+1,...audio,by:screen?'จอกลาง':r.members[i].name});
    }else if(action==='setMusicPlayback'){
      requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
      requireThat(typeof request.playing==='boolean','สถานะเพลงไม่ถูกต้อง');
      music.playing=request.playing && music.tracks.length>0;
    }else if(action==='setAmbience'){
      requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
      requireThat(typeof request.enabled==='boolean','สถานะเพลงบรรยากาศไม่ถูกต้อง');
      music.ambienceEnabled=request.enabled;
    }else{
      requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
      const previous=r.previousTracks??=[];
      if(action==='previousTrack'){
        requireThat(request.musicRevision===music.revision,'เพลงเปลี่ยนแล้ว',409);
        requireThat(previous.length && music.tracks.length<50,'ย้อนเพลงไม่ได้');
        if(music.tracks.length)music.tracks[0].key=-(music.revision+1);
        music.tracks.unshift({...previous.pop(),key:music.revision+1});
      }else{
        requireThat(music.tracks.length && music.tracks[0].key===request.key,'เพลงเปลี่ยนแล้ว',409);
        previous.push(music.tracks.shift());
        if(previous.length>50)previous.shift();
        if(!music.tracks.length)music.playing=false;
      }
      music.canGoBack=previous.length>0;
    }
    music.revision++;
    return {music};
  }
  if(action==='setController'){
    requireThat(screen,'เฉพาะจอกลาง',403);
    const current=r.engine?r.engine.state(-1):r;
    requireThat(version===current.version,'สถานะห้องเปลี่ยนแล้ว เลือกผู้เล่นอีกครั้ง',409);
    if(request.targetName===null){
      r.controllerToken=null;
      r.controllerAuto=false;
    }else{
      const target=r.members.find(member=>member.name===request.targetName);
      requireThat(target,'ไม่พบผู้เล่น');
      r.controllerToken=target.token;
      r.controllerAuto=true;
    }
    r.settingsRevision=(r.settingsRevision??0)+1;
    return play({action:'state',code,token},origin);
  }
  if(action==='updateSettings'){
    requireThat(r.screenToken && canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
    const phase=r.engine?r.engine.state(-1).phase:r.phase;
    requireThat(phase!=='playing','ปรับตั้งค่าได้เฉพาะตอนยังไม่เริ่มรอบ',400);
    if(r.mode==='dm'){
      requireThat(phase==='waiting','กลับห้องรอก่อนเปลี่ยนการตั้งค่า');
      requireThat(version===r.engine.state(-1).version && request.settingsRevision===r.settingsRevision,'ข้อมูลห้องเปลี่ยนแล้ว กรุณาตรวจอีกครั้ง',409);
      r.settings=dmSettings(r.members.length,request.settings);
      r.settingsRevision++;
      return play({action:'state',code,token},origin);
    }
    requireThat(request.mode!=='dm','เปลี่ยนเกมแล้ว',409);
    r.settings=sanitizeSettings(r.mode,r.settings,request.settings);
    r.settingsRevision=(r.settingsRevision??0)+1;
    return {settings:{...r.settings},settingsRevision:r.settingsRevision};
  }
  if(action==='removePlayer'){
    requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
    const current=r.engine?r.engine.state(-1):r;
    requireThat(version===current.version,'สถานะห้องเปลี่ยนแล้ว เลือกผู้เล่นอีกครั้ง',409);
    const target=r.members.find(member=>member.name===request.targetName);
    requireThat(target,'ไม่พบผู้เล่น');
    if(!screen)requireThat(target.token!==token,'ใช้ออกจากห้องแทนการนำตัวเองออก',400);
    if(r.engine){
      r.engine.leave(target.id,true);
      r.members.splice(r.members.indexOf(target),1);
      syncController(r);
    }else play({action:'leave',code,token:target.token},origin);
    return play({action:'state',code,token},origin);
  }
  if(action==='switchGame'){
    requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
    const current=r.engine?r.engine.state(-1):r;
    requireThat(version===current.version,'สถานะห้องเปลี่ยนแล้ว',409);
    requireThat(typeof mode==='string' && roomModes.has(mode) && mode!==r.mode,'เลือกเกมอื่น');
    // Keep versions increasing so commands from the previous game stay invalid.
    const next={mode,music:r.music,previousTracks:r.previousTracks,screenToken:r.screenToken,
      controllerToken:r.controllerToken,controllerAuto:r.controllerAuto,
      settings:defaultSettings(mode),settingsRevision:(r.settingsRevision??0)+1,
      members:[],active:Date.now()};
    if(engines[mode])next.engine=engines[mode]({code,initialVersion:version+1});
    else Object.assign(next,{version:version+1,phase:'waiting',turn:0,deck:[],history:[]});
    next.members=r.members.map(({name,token})=>next.engine?
      {name,token,id:next.engine.join(name)}:{name,token,hand:[]});
    rooms.set(code,next);
    return play({action:'state',code,token},origin);
  }
  const settingsMatch=request.settingsRevision===undefined || request.settingsRevision===r.settingsRevision;
  const since=action==='state' && request.musicRevision===r.music?.revision && settingsMatch ? request.since : undefined;
  const me=r.members[i];
  r.active=Date.now();
  const controlMeta=r.screenToken?{
    isController,
    controllerName:controllerName(r),
    settingsRevision:r.settingsRevision,
    ...(canControl?{settings:{...r.settings}}:{})
  }:{};
  if(r.engine){
    // Resolve identity only from the authenticated room, never from request.you.
    const actor=screen?-1:me.id;
    if(action==='invite'){
      requireThat(screen,'เฉพาะจอกลาง',403);
      r.engine.state(actor);
      return invitation(code,origin);
    }
    if(action==='leave'){
      if(screen)rooms.delete(code);
      else {
        r.engine.leave(actor);
        r.members.splice(i,1);
        syncController(r);
      }
      return {left:true};
    }
    if(action==='reset'){
      requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
      r.engine.command(-1,{...request,action:r.mode==='spy'?'spyCancel':'reset'});
    }else if(!['create','join','state'].includes(action)){
      const commandActor=canControl && controllerEngineActions.has(action) ? -1 : actor;
      if(r.mode==='dm' && action==='start'){
        requireThat(canControl,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
        requireThat(request.settingsRevision===r.settingsRevision,'การตั้งค่าเปลี่ยนแล้ว กรุณาตรวจอีกครั้ง',409);
        const leader=r.members.find(m=>m.token===r.controllerToken)?.id;
        r.engine.command(commandActor,request,r.settings,leader);
      }else{
        const commandReq=action==='start' && canControl ? mergeStartRequest(r,request) : request;
        r.engine.command(commandActor,commandReq);
      }
    }
    const snapshot=r.engine.state(actor,since);
    if(snapshot.unchanged)return {...snapshot,isController};
    if(r.mode==='dm'&&canControl&&snapshot.leaderId){
      snapshot.guideSeats=r.engine.guideSeats();
    }
    return {...snapshot,...controlMeta,token:issued};
  }
  if(action==='invite'){
    requireThat(host && (screen || r.phase==='waiting'),'เฉพาะเจ้าของห้องที่เปิดรับผู้เล่น',403);
    return invitation(code,origin);
  }
  if(action==='leave'){
    if(screen){rooms.delete(code);return {left:true}}
    if(i===r.turn)r.shown=null;
    if(r.holders)for(const [rank,entry] of Object.entries(r.holders)){
      if(entry.name===me.name)delete r.holders[rank];
    }
    r.members.splice(i,1);
    syncController(r);
    if(!r.members.length && !r.screenToken) rooms.delete(code);
    else {
      if(i<r.turn) r.turn--;
      r.turn%=r.members.length||1;
      if((r.members.length<(r.screenToken?1:2) || (!r.deck.length && r.shown==null)) && r.phase==='playing'){r.phase='finished';r.shown=null}
      r.version++;
    }
    return {left:true};
  }
  if(action==='reset'){
    requireThat(host||isController,'เฉพาะจอกลางหรือผู้คุมจอกลาง',403);
    requireThat(version===r.version,'สถานะเปลี่ยนแล้ว กำลังอัปเดต',409);
    delete r.holders;
    r.deck=[];r.extra=0;r.history=[];r.members.forEach(m=>m.hand=[]);r.shown=null;r.turn=0;r.phase='waiting';r.version++;
  }else if(!['create','join','state'].includes(action)){
    requireThat(version===r.version,'สถานะเปลี่ยนแล้ว กำลังอัปเดต',409);
    if(action==='start'){
      requireThat((host||isController) && r.phase!=='playing' && r.members.length>=(r.screenToken?1:2),'รอเจ้าของห้องและผู้เล่นให้พร้อม');
      if(r.mode==='ranks'){
        const deckCount=Object.hasOwn(request,'deckCount')?request.deckCount:(r.settings?.deckCount??1);
        requireThat(ranks.deckCounts.includes(deckCount),'เลือกจำนวนสำรับตั้งแต่ 1 ถึง 4');
        r.deck=ranks.packIds(deckCount);
        if(r.screenToken)r.holders={};
      }else r.deck=Array.from({length:games[r.mode].cards.length},(_,id)=>id);
      // Large groups get at least one turn each, without repeats until the pack runs out.
      r.extra=r.screenToken?Math.max(0,r.members.length-r.deck.length):0;
      r.history=[];
      r.members.forEach(m=>m.hand=[]);
      r.shown=null;
      r.turn=0;
      r.phase='playing';
    }else if(action==='draw'){
      const canDraw=i===r.turn || (screen && r.mode==='ranks');
      requireThat(r.phase==='playing' && r.shown==null && canDraw,'ยังไม่ถึงตาคุณ',403);
      const owner=r.members[r.turn];
      const id=r.deck.splice(randomInt(r.deck.length),1)[0];
      owner.hand.push(id);
      refill(r);
      if(r.screenToken){
        const entry={name:owner.name,id};
        r.history.push(entry);
        if(r.holders){
          const {rank}=ranks.cards[id];
          if(ranks.specialRanks.includes(rank))r.holders[rank]=entry;
        }
        r.shown=id;
      }else{
        r.turn=(i+1)%r.members.length;
        if(!r.deck.length) r.phase='finished';
      }
    }else if(action==='next'){
      requireThat(r.screenToken && r.phase==='playing' && r.shown!=null && (screen || i===r.turn),'ยังส่งคิวไม่ได้',403);
      r.shown=null;
      r.turn=(r.turn+1)%r.members.length;
      if(!r.deck.length)r.phase='finished';
    }else requireThat(false,'คำสั่งไม่ถูกต้อง');
    r.version++;
  }
  if(since===r.version)return {unchanged:true,code,version:r.version,you:i,display:!!r.screenToken,isController};
  // Only the shared screen receives the round log of public reveals.
  return {code,token:issued,mode:r.mode,version:r.version,phase:r.phase,
    names:r.members.map(m=>m.name),you:i,turn:r.turn,leftCount:r.deck.length+(r.extra||0),hand:screen?[]:[...me.hand],
    ...(screen?{history:r.history}:{}),
    ...(screen && r.holders?{holders:r.holders}:{}),
    ...(r.screenToken?{display:true,shown:screen||i===r.turn?r.shown??null:null,revealed:r.shown!=null,...controlMeta}:{})};
}

async function loadTitle(music,item,fetchTitle){
  const url=new URL('https://www.youtube.com/oembed');
  url.searchParams.set('url','https://www.youtube.com/watch?v='+item.videoId);
  url.searchParams.set('format','json');
  try{
    const response=await fetchTitle(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!response.ok)return;
    const {title}=await response.json();
    if(typeof title==='string' && title.trim() && music.tracks.includes(item)){
      item.title=title.trim().slice(0,250);
      music.revision++;
    }
  }catch{ /* Keep the video ID when metadata is unavailable. */ }
}

export async function handle(req,res,fetchTitle=fetch){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method==='GET' && assets.has(req.url)){
    const {type,body,source}=assets.get(req.url);
    if(type==='image/webp')res.setHeader('Cache-Control','public, max-age=86400');
    res.setHeader('Content-Type',type.startsWith('text/')?type+'; charset=utf-8':type);
    if(source){
      try{return res.end(await readFile(source))}
      catch{res.statusCode=404;return res.end()}
    }
    return res.end(body);
  }
  res.setHeader('Content-Type','application/json; charset=utf-8');
  try{
    requireThat(req.method==='POST' && req.url==='/api/room', 'ไม่พบหน้า',404);
    requireThat(req.headers['content-type']==='application/json','ต้องส่ง JSON');
    let data='';
    req.setEncoding('utf8');
    for await(const chunk of req){
      data+=chunk;
      requireThat(data.length<=2048,'ข้อมูลยาวเกินไป',413);
    }
    const request=JSON.parse(data);
    const result=play(request,req.headers.origin);
    if(request.action==='addTrack'){
      const item=result.music.tracks.at(-1);
      if(item.videoId)void loadTitle(result.music,item,fetchTitle);
    }
    if(result.display){
      const room=rooms.get(result.code);
      const music=room.music;
      if((result.you===-1 || result.isController) && request.presence){
        const now=Date.now();
        result.presence=room.members.map(m=>{
          const age=now-m.seen;
          return age>=30000?2:age>=10000?1:0;
        });
      }
      if(music && request.musicRevision!==music.revision)result.music=music;
    }
    if(result.unchanged){
      return res.end(JSON.stringify({unchanged:true,serverNow:result.serverNow,presence:result.presence}));
    }
    res.end(JSON.stringify(result));
  }catch(e){
    res.statusCode=e.status||400;
    res.end(JSON.stringify({error:e.status?e.message:'ข้อมูลไม่ถูกต้อง'}));
  }
}

export function startHost(server, openBrowser, log=console.log){
  function listen(port){
    function failed(error){
      server.off('listening',ready);
      if(error.code==='EADDRINUSE' && port!==0)return listen(0);
      log('เปิดเซิร์ฟเวอร์ไม่ได้ ('+error.code+') กรุณาตรวจสอบสิทธิ์เครือข่ายของ Terminal');
      process.exitCode=1;
    }
    function ready(){
      server.off('error',failed);
      const url='http://127.0.0.1:'+server.address().port+'/';
      log('Cradzaza พร้อมเล่น '+url);
      log('เลือกเกม → จอกลาง iPad แล้วให้เพื่อนใน Wi-Fi เดียวกันสแกน QR');
      log('เปิดหน้าต่างนี้ไว้ระหว่างเล่น กด Control+C เมื่อจบเกม');
      for(const net of Object.values(networkInterfaces()).flat()){
        if(!net.internal && net.family==='IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(net.address))
          log('เปิดใน Safari บน iPad → http://'+net.address+':'+server.address().port+'/ แล้วเลือก “จอกลาง iPad”');
      }
      openBrowser(url);
    }
    server.once('error',failed);
    server.once('listening',ready);
    server.listen(port,'0.0.0.0');
  }
  listen(3000);
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=createServer(handle);
  if(!process.argv.includes('--open')){
    const port=Number(process.env.PORT||3000);
    server.listen(port,()=>console.log('Cradzaza http://localhost:'+port));
  }else startHost(server,url=>execFile('/usr/bin/open',[url],error=>{
    if(error)console.log('กรุณาเปิดลิงก์นี้ในเบราว์เซอร์ '+url);
  }));
}
