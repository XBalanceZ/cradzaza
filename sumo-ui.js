(()=>{
  const el=id=>document.getElementById(id);
  const colors=['#ff615b','#56bcff','#ffc437','#65db93','#b792ff','#fb8ecc','#2cdace','#ff9042','#8897ff','#b6e857','#ffebaf','#ca906f'];
  const powers={big:'#ff9c27',shield:'#43ceff',bomb:'#ff3440',ice:'#bb8aff'};
  const pad=el('sumoPad'),arena=el('sumoArena'),hud=el('sumoHud');
  let x=0,z=0,jump=false,dash=false,pointer=null,frame=0,scene,snapshot,received;
  const medals=['#ffbf31','#c3deff','#ee8c58'];
  let ceremonyStart=0;
  const tags=new Map(),poses=new Map();
  function steer(e){
    if(pointer!==e.pointerId)return;
    const r=pad.getBoundingClientRect(),limit=r.width*.33;
    const a=e.clientX-r.left-r.width/2,b=e.clientY-r.top-r.height/2;
    const d=Math.max(limit,Math.hypot(a,b));
    x=a/d;z=b/d;
    pad.firstElementChild.style.transform='translate('+x*limit+'px,'+z*limit+'px)';
  }
  function release(){
    pointer=null;x=z=0;jump=dash=false;
    pad.firstElementChild.style.transform='';
  }
  pad.onpointerdown=e=>{
    if(pointer!==null)return;
    pointer=e.pointerId;pad.setPointerCapture(pointer);steer(e);
    window.SumoUI.onControl?.();
  };
  pad.onpointermove=steer;
  pad.onlostpointercapture=e=>{
    if(pointer===e.pointerId){
      pointer=null;x=z=0;pad.firstElementChild.style.transform='';
      window.SumoUI.onControl?.();
    }
  };
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  el('sumoJump').onclick=()=>{jump=true;window.SumoUI.onControl?.()};
  el('sumoDash').onclick=()=>{dash=true;window.SumoUI.onControl?.()};

  // Orthographic camera looking down the positive Z side of the ring.
  function floorTiles(s,t,draw){
    s.tiles.forEach((color,i)=>{
      const age=s.stage==='drop'&&color!==s.target?Math.max(0,(t-s.deadline+1500)/1000):0;
      if(age>.85)return;
      draw(2*(i%s.n)+1-s.n+(Math.floor(i/s.n)%2?s.shift:-s.shift),-18*age*age,2*Math.floor(i/s.n)+1-s.n,
        window.games.rush.palette[color],s.level>=4&&i%5===0);
    });
  }
  function renderer(canvas){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(type,src){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    shader(gl.VERTEX_SHADER,`
      attribute vec3 point,normal;
      uniform vec3 center,size;
      uniform vec2 scale;
      uniform mat3 spin;
      uniform vec3 pivot;
      varying vec3 n;
      void main(){
        vec3 p=pivot+spin*(center+point*size-pivot);
        gl_Position=vec4(vec2(p.x,.8*p.y-.6*p.z)*scale,-(.6*p.y+.8*p.z)/40.,1.);
        n=spin*(normal/size);
      }`);
    shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 n;
      uniform vec3 color;
      void main(){
        vec3 v=normalize(n);
        float light=max(0.,dot(v,vec3(-.46,.84,.28)));
        float rim=pow(1.-max(0.,dot(v,vec3(0.,.6,.8))),3.);
        gl_FragColor=vec4(color*(vec3(.55,.51,.62)+light*vec3(.58,.57,.48))+.11*rim,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
    const uniform=k=>gl.getUniformLocation(program,k);
    const center=uniform('center'),size=uniform('size'),color=uniform('color'),scale=uniform('scale');
    const spin=uniform('spin'),pivot=uniform('pivot');
    const identity=[1,0,0,0,1,0,0,0,1];
    gl.uniformMatrix3fv(spin,false,identity);
    const data=[];
    function ring(y,r,ny,nr){
      for(let i=0;i<=32;i++){
        const t=i*Math.PI/16,c=Math.cos(t),s=Math.sin(t);
        data.push(c*r,y,s*r,c*nr,ny,s*nr);
      }
    }
    // Build a single strip per mesh with degenerate triangles at seams.
    function mesh(rows){
      const offset=data.length/6;
      for(let j=1;j<rows.length;j++){
        const a=data.length;ring(...rows[j-1]);ring(...rows[j]);
        const row=data.splice(a);
        if(j>1)data.push(...data.slice(-6),...row.slice(0,6));
        for(let i=0;i<198;i+=6)data.push(...row.slice(i,i+6),...row.slice(i+198,i+204));
      }
      return [offset,data.length/6-offset];
    }
    const ball=mesh(Array.from({length:17},(_,i)=>{
      const t=i*Math.PI/16;return [Math.cos(t),Math.sin(t),Math.cos(t),Math.sin(t)];
    }));
    const drum=mesh([[1,0,1,0],[1,1,1,0],[1,1,0,1],[-1,1,0,1],[-1,1,-1,0],[-1,0,-1,0]]);
    const cube=[data.length/6,36];
    for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
      const normal=[0,0,0];normal[axis]=side;
      for(const i of [0,1,2,2,1,3]){
        const pos=normal.slice();
        pos[(axis+1)%3]=i&1?1:-1;
        pos[(axis+2)%3]=i&2?1:-1;
        data.push(...pos,...normal);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(const [i,key] of ['point','normal'].entries()){
      const loc=gl.getAttribLocation(program,key);
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,i*12);
    }
    const palette=new Map();
    function draw(c,x,y,z,w,h,d,shape=ball){
      if(!palette.has(c))palette.set(c,[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));
      gl.uniform3fv(color,palette.get(c));gl.uniform3f(center,x,y,z);gl.uniform3f(size,w,h,d);
      gl.drawArrays(shape===cube?gl.TRIANGLES:gl.TRIANGLE_STRIP,...shape);
    }
    function bear(p,t,pose){
      const c=colors[p.color],k=p.big>t?1.45:1,fur=p.ice>t?'#cfc0ff':c;
      const hop=.035*Math.sin(t*.009+p.color);
      const part=(col,x,y,z,w,h,d)=>draw(col,pose.x+x*k,pose.y+(y+hop)*k,pose.z+z*k,w*k,h*k,d*k);
      if(pose.roll){
        // Rotate the complete mesh about the tangent to the edge of the ring.
        const d=Math.hypot(p.x,p.z),a=p.x/d,b=p.z/d;
        const c=Math.cos(pose.roll),v=Math.sin(pose.roll),m=1-c;
        gl.uniform3f(pivot,pose.x,pose.y+k,pose.z);
        gl.uniformMatrix3fv(spin,false,[1-a*a*m,-a*v,-a*b*m,a*v,c,b*v,-a*b*m,-b*v,1-b*b*m]);
      }
      if(p.alive)draw('#b87852',pose.x,.027,pose.z,.72*k,.018,.57*k);
      if(p.alive&&p.shield>t)draw('#63eeff',pose.x,.055,pose.z,.98*k,.02,.98*k,drum);
      for(const side of [-1,1]){
        part(fur,side*.35,.19,0,.27,.19,.35);
        part(fur,side*.65,.7+(pose.cheer||0),.08,.22,.29,.23);
        const tall=p.color%3===1;
        part(fur,side*.42,1.57,-.06,.21,tall?.49:.22,.16);
        part('#ffb2af',side*.42,1.61,.04,.12,tall?.34:.11,.09);
      }
      part(fur,0,.76,0,.69,.66,.63);
      part('#fff0cc',0,.74,.36,.48,.49,.31);
      part('#332645',0,.53,0,.71,.16,.69);
      part('#ffcf4f',0,.53,.67,.14,.13,.06);
      part(fur,0,1.29,0,.67,.55,.61);
      for(const side of [-1,1]){
        part('#291c35',side*.24,1.42,.56,.063,.089,.055);
        part('#ffffff',side*.24-.015,1.46,.602,.021,.023,.02);
        part('#ff927f',side*.39,1.28,.483,.095,.048,.04);
      }
      part('#fff1ce',0,1.23,.56,.24,.17,.13);
      part('#372136',0,1.31,.69,.085,.054,.04);
      if(pose.roll)gl.uniformMatrix3fv(spin,false,identity);
    }
    return (s,t,px,w,h)=>{
      const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(1920*1080/Math.max(1,w*h)));
      if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      }
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(scale,2*px/w,2*px/h);
      if(s.podium){
        draw('#492955',0,-2.85,0,4.55,.32,2.1,drum);
        draw('#ffcf72',0,-2.54,0,4.55,.045,2.1,drum);
        for(const p of s.podium){
          const pose=poses.get(p.id),{x,top}=pose;
          const metal=medals[p.rank],height=top+2.5;
          draw(metal,x,top-height/2,0,1.25,height/2,1.18,drum);
          draw('#fff0bf',x,top-.12,0,1.27,.06,1.2,drum);
          draw('#4e2745',x,top+.012,0,.72,.012,.53);
          bear(p,t,pose);
          if(p.rank===0&&s.age>1.65){
            const y=pose.y+2.42+.06*Math.sin(t*.005);
            draw('#ffbf21',x,y,0,.37,.095,.37,drum);
            for(let i=0;i<6;i++){
              const a=i*Math.PI/3+t*.001;
              draw('#ffdf52',x+.31*Math.cos(a),y+.12,.31*Math.sin(a),.075,.16,.075);
            }
            draw('#e7475a',x,y,.37,.09,.09,.06);
          }
        }
        if(s.age>1.65&&s.age<6){
          for(let i=0;i<85;i++){
            const a=(s.age-1.65)*(1+i%5*.1)-i%7*.09;
            if(a<0)continue;
            draw(colors[i%12],Math.sin(i*47)*4.8+.32*Math.sin(4*a+i),5+i%4-2.9*a,Math.cos(i)*2,
              .06,.022+.06*Math.abs(Math.sin(i+6*a)),.035,drum);
          }
        }
        return;
      }
      if(s.mode==='rush'){
        floorTiles(s,t,(x,y,z,c,ice)=>{
          draw(c,x,y-.25,z,.97,.25,.97,cube);
          if(ice)draw('#ffffff',x+.57,y+.01,z-.6,.22,.012,.06,cube);
        });
        for(const p of s.fighters)if(poses.has(p.id)){
          const pose=poses.get(p.id);
          if(p.alive&&p.id===s.you)draw('#fffca6',pose.x,.038,pose.z,.94,.018,.94,drum);
          bear(p,t,pose);
        }
        return;
      }
      const r=s.radius;
      for(let i=0;i<16;i++){
        const a=i*2.4;
        draw('#fff3ec',Math.sin(a)*10+Math.sin(t*.00025+i),-3-i%4,Math.cos(a)*12,2.8,.72,1.5);
      }
      for(const side of [-1,1]){
        const x=side*6.5;
        draw('#b13237',x,0,-6,.15,2.4,.15,drum);
        draw('#ffca57',x,2.32,-6,.22,.19,.22,drum);
        for(let j=0;j<3;j++)draw('#ff6385',x+side*.36,2-j*.36,-6,.4,.28,.25);
      }
      draw('#65304a',0,-1.05,0,r*.93,.42,r*.93,drum);
      draw('#bd4140',0,-.63,0,r,.51,r,drum);
      draw('#ffae47',0,-.24,0,r+.035,.095,r+.035,drum);
      draw('#ffd88a',0,-.09,0,r,.09,r,drum);
      draw('#ffeedd',0,.005,0,r-.22,.004,r-.22,drum);
      draw('#ffc176',0,.011,0,r-.34,.004,r-.34,drum);
      for(let i=0;i<56;i++){
        const a=i*Math.PI/28;
        draw(i%2?'#fff1ae':'#eba448',r*Math.cos(a),0,r*Math.sin(a),.114,.105,.114);
      }
      for(const side of [-1,1])draw('#fcf0d8',side*.52,.018,0,.065,.003,.75,drum);
      if(s.item)draw(powers[s.item.kind],s.item.x,.62+.14*Math.sin(t*.006),s.item.z,.4,.4,.4);
      for(const p of s.fighters)if(poses.has(p.id))bear(p,t,poses.get(p.id));
    };
  }
  function fallback(){
    const canvas=document.createElement('canvas');
    canvas.id='sumoWorld';
    el('sumoWorld').replaceWith(canvas);
    const ctx=canvas.getContext('2d');
    return (s,t,px,w,h)=>{
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      ctx.clearRect(0,0,w,h);
      function disc(x,y,z,r,c,ratio=1){
        ctx.beginPath();
        ctx.ellipse(w/2+x*px,h/2+(.6*z-.8*y)*px,r*px,r*px*ratio,0,0,Math.PI*2);
        ctx.fillStyle=c;ctx.fill();
      }
      if(s.podium){
        disc(0,-2.5,0,4.55,'#492955',.3);
        for(const p of s.podium){
          const {x,top}=poses.get(p.id);
          ctx.fillStyle=medals[p.rank];
          ctx.fillRect(w/2+(x-1.22)*px,h/2-.8*top*px,2.44*px,(top+2.5)*.8*px);
          disc(x,top,0,1.22,'#fff0bf',.28);
        }
      }else if(s.mode==='rush'){
        floorTiles(s,t,(x,y,z,c,ice)=>{
          ctx.fillStyle=c;
          ctx.fillRect(w/2+(x-.97)*px,h/2+(.6*z-.8*y-.58)*px,1.94*px,1.16*px);
          if(ice)disc(x+.57,y+.02,z-.6,.16,'#ffffff',.4);
        });
      }else{
        disc(0,-.4,0,s.radius,'#9b3540',.6);
        disc(0,0,0,s.radius,'#fff2cf',.6);
        disc(0,0,0,s.radius-.2,'#ffbc78',.6);
        if(s.item)disc(s.item.x,.5,s.item.z,.38,powers[s.item.kind]);
      }
      for(const p of s.fighters)if(poses.has(p.id)){
        const {x,y,z}=poses.get(p.id),r=p.big>t?1.05:.72;
        const roll=poses.get(p.id).roll;
        if(roll){
          const cx=w/2+x*px,cy=h/2+(.6*z-.8*(y+r))*px;
          ctx.save();ctx.translate(cx,cy);ctx.rotate(x<0?-roll:roll);ctx.translate(-cx,-cy);
        }
        if(p.alive&&!s.podium)disc(x,0,z,r,p.shield>t?'#56edff':'#bb7548',.6);
        const c=p.ice>t?powers.ice:colors[p.color];
        for(const side of [-1,1])disc(x+side*r*.7,y+r*1.8,z,r*.36,c);
        disc(x,y+r,z,r,c);
        for(const side of [-1,1])disc(x+side*r*.4,y+r,z,r*.1,'#241b32');
        if(roll)ctx.restore();
      }
    };
  }
  function podiumFrame(s,t,w,h){
    const age=(performance.now()-ceremonyStart)/1000;
    const px=Math.min(w/9.6,h/8.6);
    const podium=s.order[0].id?s.order.slice(0,3):[];
    podium.forEach((p,rank)=>{
      const x=podium.length===2?(rank===0?1.4:-1.4):[0,-2.8,2.8][rank];
      const u=Math.min(1,Math.max(0,(age-(2-rank)*.42)/.82));
      const top=-2.4+[3.1,2.1,1.5][rank]*u*u*(3-2*u);
      const bounce=rank===0&&age>1.66?Math.max(0,Math.sin((age-1.66)*5)):0;
      poses.set(p.id,{x,y:top+.38*bounce,z:0,top,cheer:.72*bounce});
      if(!tags.has(p.id)){
        const tag=document.createElement('span');
        tag.textContent=(rank+1)+' · '+p.name;
        tag.style.background=medals[rank];
        el('sumoLabels').append(tag);tags.set(p.id,tag);
      }
      const tag=tags.get(p.id);
      tag.style.maxWidth=Math.max(0,2.8*px-5)+'px';
      tag.style.left=w/2+x*px+'px';
      tag.style.top=h/2+(.8*2.5+1.48)*px+'px';
      tag.style.opacity=String(u);
    });
    const fighters=podium.map((p,rank)=>({...p,rank}));
    scene({podium:fighters,fighters,age},t,px,w,h);
  }
  function animate(){
    const s=snapshot,t=s.serverNow+performance.now()-received;
    const w=arena.clientWidth,h=arena.clientHeight;
    const compact=s.you!==-1&&(w<=600||h<=540);
    const radius=compact?Math.max(5,s.radius):7;
    const px=s.mode==='rush'
      ? Math.min(w/(2*s.n+(compact?1:2)),h/(1.2*s.n+(compact?5:6)))
      : Math.min(w/(2*radius+(compact?1.6:3)),h/(1.2*radius+5.6));
    if(s.phase==='finished'){
      podiumFrame(s,t,w,h);
      frame=requestAnimationFrame(animate);
      return;
    }
    const me=s.fighters.find(p=>p.id===s.you);
    const count=s.fighters.filter(p=>p.alive).length;
    let status=t<s.start?'เตรียมตัว  '+Math.ceil((s.start-t)/1000):
      (s.you===-1?'เหลือ '+count+' คน':!me?'รอรอบหน้า':me.alive?me.name:'ตกเวทีแล้ว')+
      '  ·  '+Math.max(0,Math.ceil((s.start+75000-t)/1000))+' วิ';
    const rush=s.mode==='rush';
    if(rush){
      const target=window.games.rush;
      hud.style.background=target.palette[s.target];
      const id=me?.alive?'#'+me.num:me?'ผู้ชม':'รอบ '+s.level+' · '+count+' คน';
      const seconds=Math.max(0,Math.ceil(((t<s.start?s.start:s.deadline)-t)/1000));
      status=id+' · '+(t<s.start?'พร้อม '+seconds:s.stage==='drop'?'รอด '+count+' คน':target.labels[s.target]+' · '+seconds+' วิ');
    }
    const fallen=s.fighters.filter(p=>p.fellAt&&t-p.fellAt<1250);
    if(!rush&&fallen.length)status=fallen.map(p=>p.name).join(' · ')+' ตกเวที!';
    if(hud.textContent!==status)hud.textContent=status;
    for(const [id,until,text] of [['sumoDash',me?.dash,'พุ่งชน'],['sumoJump',me?.jump,'กระโดด']]){
      const b=el(id);
      const disabled=t<s.start||t<until||(rush&&s.stage==='drop');
      if(b.disabled!==disabled)b.disabled=disabled;
      const label=t<until?((until-t)/1000).toFixed(1):rush?'ผลัก':text;
      if(b.textContent!==label)b.textContent=label;
    }
    for(const p of s.fighters){
      if(!p.alive){
        const age=Math.max(0,(t-p.fellAt)/1000);
        tags.get(p.id)?.remove();
        if(!p.fellAt||age>=1.3){poses.delete(p.id);continue}
        const d=Math.hypot(p.x,p.z);
        const outward=rush?1:1+2.6*age/d;
        poses.set(p.id,{x:p.x*outward,z:p.z*outward,y:4*age-14*age*age,roll:age*7});
        continue;
      }
      if(!tags.has(p.id)){
        const tag=document.createElement('span');
        tag.textContent=rush?p.num:p.name;
        if(rush){
          tag.className=p.id===s.you?'rushNum rushMe':'rushNum';

        }
        tag.style.background=colors[p.color];
        el('sumoLabels').append(tag);
        tags.set(p.id,tag);poses.set(p.id,{x:p.x,y:p.y,z:p.z});
      }
      const pose=poses.get(p.id),tag=tags.get(p.id);
      if(rush)tag.style.fontSize=Math.max(compact?14:10,Math.min(20,px*.8))+'px';
      for(const k of ['x','y','z'])pose[k]+=(p[k]-pose[k])*.45;
      tag.style.left=w/2+pose.x*px+'px';
      tag.style.top=Math.max(30,h/2+(.6*pose.z-.8*(pose.y+(p.big>t?3:2.1)))*px)+'px';

    }
    scene(s,t,px,w,h);
    frame=requestAnimationFrame(animate);
  }
  function close(){
    cancelAnimationFrame(frame);frame=0;release();
    el('sumoLabels').replaceChildren();tags.clear();poses.clear();
    el('sumoBoard').hidden=true;snapshot=null;
  }
  function update(s){
    const playing=s.phase==='playing',end=s.phase==='finished';
    if(snapshot?.roundId!==s.roundId||snapshot.phase!==s.phase)close();
    snapshot=s;received=performance.now();
    el('sumoJump').hidden=s.mode==='rush';
    if(s.mode!=='rush')hud.style.background='';
    hud.className=s.mode==='rush'?'rushTarget':'';
    el('sumoBoard').hidden=!playing&&!end;
    el('sumoResults').hidden=!end;
    hud.hidden=!playing;
    arena.hidden=!playing&&!end;
    if(end&&!frame){
      ceremonyStart=received;
      const title=document.createElement('h2');
      title.textContent=s.order[0].id?'🏆 '+s.order[0].name+' ชนะ':'เสมอ';
      el('sumoResults').replaceChildren(title);
    }
    const me=s.fighters.find(p=>p.id===s.you);
    el('sumoControls').hidden=!playing||!me;
    el('sumoControls').style.visibility=s.endingAt||!me?.alive?'hidden':'visible';
    if((playing||end)&&!frame){
      if(!scene){
        try{scene=renderer(el('sumoWorld'))}catch(error){console.warn(error)}
        if(!scene)scene=fallback();
      }
      animate();
    }
  }
  function input(s){
    if(s.stage==="drop"||s.endingAt||!s.fighters.some(p=>p.id===s.you&&p.alive))return null;
    const data={x,z,dash,jump,level:s.level,roundId:s.roundId};
    dash=jump=false;
    return data;
  }
  window.SumoUI={update,input,close};
})();
