// 3D presentation only. Never write to pooled shots, weapons or simulation RNG.
// Independent voice budget: using playNoise or its activeSounds cap here
// would change the game's random stream and future spawns.
function createArenaSound() {
  // Start/end pitch, length, noise mix, level at the shared SFX bus.
  const voices={
    orbital:[980,2450,.14,.02,.055], missiles:[94,680,.24,.72,.14],
    shockwave:[179,36,.36,.13,.14], lightning:[3100,470,.16,.47,.095],
    flame:[150,69,.38,.89,.11], spread:[365,81,.13,.52,.09],
    mines:[745,1660,.11,.03,.065], plasma:[480,114,.28,.07,.095],
    blast:[144,34,.38,.45,.16], stompy:[119,31,.65,.16,.56],
    bomb:[135,32,1.02,.23,.32]
  };
  const buffers=new Map(), last=new Map();
  let playing=0;
  return function sound(id,level=getWeaponLevel(id)){
    if(!audioCtx || !sfxGain || !effects.sound || !level || playing>=(id==='bomb'?11:10))return;
    const now=audioCtx.currentTime;
    if(now-(last.get(id)??-1)<(id==='flame'?.25:.064))return;
    last.set(id,now);
    const key=id+level;
    if(!buffers.has(key)){
      const [from,to,length,noise,gain]=voices[id];
      const rate=audioCtx.sampleRate, size=Math.ceil(rate*length*(1+level*.047));
      const buffer=audioCtx.createBuffer(1,size,rate), data=buffer.getChannelData(0);
      let phase=0, seed=733, filtered=0;
      for(let i=0;i<size;i++){
        const u=i/size;
        phase+=2*Math.PI*(to+(from-to)*(1-u)**(id==='bomb'?15:3))*(1+level*.027)/rate;
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const n=seed/2147483648-1;
        filtered+=(n-filtered)*(id==='flame'?.06:.21);
        const grain=id==='lightning'?n:filtered*2;
        const harmonics=Math.sin(phase)+.04*level*Math.sin(phase*2.01)+.022*level*Math.sin(phase*3.04);
        const chop=id==='lightning'?.16+.84*Math.abs(Math.sin(u*(4+level)*Math.PI))**4:1;
        const attack=id==='missiles'?Math.min(1,.35+u*4):Math.min(1,i/40);
        const echo=id==='bomb' && u>.14?.19*data[i-Math.floor(rate*.13)]:0;
        data[i]=((1-noise)*harmonics+noise*grain)*chop*attack*(1-u)**2*gain*(.77+level*.06)+echo;
      }
      buffers.set(key,buffer);
    }
    const source=audioCtx.createBufferSource();
    source.buffer=buffers.get(key);
    source.connect(sfxGain);
    source.onended=()=>playing--;
    source.start();
    playing++;
  };
}

function createArsenal({box,plate,spike,dome,light,shadow}){
  const sound=createArenaSound(), tau=Math.PI*2;
  const {cos,sin}=Math;
  const impacts=new WeakSet(), detonations=[];
  let previous=[], mineList, tier, visible, t, state, level, demo;
  let lastBomb=0;
  const lastEnemies=[], fractured=[];

  function rupture(){
    const remaining=game.smartBombFlash;
    if(remaining>0 && remaining>lastBomb){
      sound('bomb',8);
      fractured.length=0;
      for(const e of lastEnemies)if(!e.active)fractured.push(e);
    }
    lastEnemies.length=0;
    for(const e of game.enemies)if(e.active && visible(e))lastEnemies.push(e);
    lastBomb=remaining;
    if(remaining<=0){fractured.length=0;return;}
    const f=1-remaining/.4, p=game.player;
    for(const e of fractured){
      const c=parseInt(e.color.slice(1),16);
      const outward=Math.atan2(e.y-p.y,e.x-p.x);
      const count=11-4*tier;
      for(let j=0;j<count;j++){
        const a=j*2.4+outward,d=(.22+f)*e.size*(.71+.26*sin(j*37));
        const drift=f*(36+14*sin(j*15));
        const x=e.x+d*cos(a)+drift*cos(outward);
        const y=e.y+d*sin(a)+drift*sin(outward);
        const r=(1-f)*(5+e.size*.25);
        box(x,y,5+sin(f*Math.PI)*(24+14*sin(j)),r*1.5,r*.67,r,
          j%4?c:0x536887,.14,a+f*6);
      }
    }
    // Move the light outward with the front instead of bleaching the hero.
    if(effects.flash && tier<2){
      const radius=45+f*235;
      for(let j=0;j<18;j++){
        const a=tau*j/18;
        light(p.x+cos(a)*radius,p.y+sin(a)*radius,50*(1-f),0x033153);
      }
    }
  }

  function shot(b,type=b._type){
    if(!visible(b))return;
    const {x,y}=b,a=Math.atan2(b.vy,b.vx),dx=cos(a),dy=sin(a);
    if(type==='missile'){
      const l=level('missiles'), r=6+l*.56;
      light(x-dx*r,y-dy*r,24+2*l,0xb73507);
      for(const side of [-1,1]){
        box(x-dx*r-dy*side*4,y-dy*r+dx*side*4,6,9,3,3,0xff4412,.32,a-side*.52);
      }
      box(x,y,6,2*r,5+l*.26,5,0xb5d6ed,.04,a);
      box(x+dx*r,y+dy*r,6,6,5,5,l>6?0x65faff:0xff5114,.4,a);
      box(x,y,9,r,2,1,0x36447a,0,a);
      const exhaust=r*(1.1+.28*sin(51*t+x));
      box(x-dx*(r+exhaust*.5),y-dy*(r+exhaust*.5),6,exhaust,4,2,0xff4a06,.5,a);
      box(x-dx*(r+2),y-dy*(r+2),7,6,2,2,0xffdb58,.75,a);
      for(let j=0;j<5-tier*2;j++){
        const d=r+exhaust+4+j*6, w=6+j*2;
        light(x-dx*d,y-dy*d+sin(t*7+j)*2,w,0x292532);
      }
    }else{
      const laser=type==='laser', l=laser?1:level('spread');
      const c=laser?0x00baff:0xff9e0d, r=laser?11:4+l*.7;
      light(x,y,r*3,laser?0x005598:0x963807);
      box(x-dx*r*.6,y-dy*r*.6,3,r*2.5,3+l*.24,2,c,.52,a);
      box(x,y,4,r*1.5,1.8,2,0xffffff,1,a);
    }
  }

  function mine(m,l){
    const {x,y}=m,r=10+l*.65, studs=4+l;
    const armed=m.armed, pulse=.5+.5*sin(m.pulseTimer*(armed?8:18));
    const lamp=armed?(l>=7?0xff305c:0xff6509):0xffdf21;
    shadow(x,y,30);
    light(x,y,r*2,armed?0x6f1705:0x484211);
    plate(x,y,3,r*2,r*2,6,0x323959);
    plate(x,y,7,r*1.56,r*1.56,3,0x9c4414);
    plate(x,y,9,r*1.28,r*1.28,4,0x171d31);
    for(let j=0;j<studs;j++){
      const a=tau*j/studs;
      spike(x+cos(a)*r*.85,y+sin(a)*r*.85,9,5,5,9,0xffac37,.18);
    }
    dome(x,y,12,r*.72,r*.72,6,lamp,.08+pulse*effects.flash);
  }

  function fire(seg,l){
    const {x,y}=seg, life=seg.life/seg.maxLife;
    const r=seg.radius*(.28+.72*life), flicker=t*10+x*.24+y*.33;
    light(x,y,r*1.25,0x541901);
    for(let j=0;j<3-tier;j++){
      const a=flicker+j*2.4;
      const u=x+sin(a)*r*.39,v=y+cos(a*.77)*r*.22;
      const near=Math.min(1,Math.hypot(x-game.player.x,y-game.player.y)/40);
      const h=(12+l*3.5)*(1+.33*cos(a))*life*(.18+.82*near);
      spike(u,v,h*.5,r*.68,r*.66,h,life<.35?0x702310:0xee3105,.15,a);
      if(life>.3)spike(u,v+r*.22,h*.32,r*.39,r*.45,h*.69,life>.7?0xffcd35:0xff7604,.35,a);
    }
    if(tier===0){
      const age=(t*1.9+Math.abs(sin(x+y))*7)%1;
      const up=(21+l*6)*age;
      light(x+sin(flicker*.28)*r*.45,y-up,8+r*.41,0x1d1615);
      if(age<.8)box(x+sin(flicker*.42)*r*.6,y,up+8,2,2,4,0xff8c0c,.6,flicker);
    }
  }

  // Silent attract-mode choreography uses the real AI's position and shots.
  // Keep showcase data separate from the last run's pools and damage rules.
  const trail=[], demoMines=[];
  let lastTime=-1;
  function showcase(){
    const phase=Math.floor(t/2.5)%4, p=game.player;
    const scene={
      orbital:{angle:t*3.5}, lightning:{arcs:[]}, shockwave:{activeDuration:0},
      flame:{trail}, mines:{placed:demoMines}, plasma:{waves:[]}, missiles:{explosions:[]}
    };
    if(t<lastTime || t-lastTime>.5){trail.length=0;demoMines.length=0;}
    lastTime=t;
    level=id=>id==='orbital' && phase!==0?0:5;
    for(const b of demoBullets)shot(b,['laser','missile','laser','spread'][phase]);
    if(phase===0 && t%.8<.18){
      let from=p;
      const targets=game.enemies.filter(e=>visible(e) && e.active && e.spawnTimer<=0)
        .sort((a,b)=>dist(a.x,a.y,p.x,p.y)-dist(b.x,b.y,p.x,p.y));
      for(const e of targets.slice(0,3)){
        scene.lightning.arcs.push({x1:from.x,y1:from.y,x2:e.x,y2:e.y,life:.15*(1-t%.8/.18)});
        from=e;
      }
    }
    if(phase===1 && (!trail.length || t-trail[trail.length-1].born>.042)){
      trail.push({x:p.x,y:p.y,born:t,maxLife:.8,radius:22});
    }
    while(trail.length && t-trail[0].born>=.8)trail.shift();
    for(const seg of trail)seg.life=.8-(t-seg.born);
    if(phase===2){
      if(!demoMines.length || t-demoMines[demoMines.length-1].born>1){
        demoMines.push({x:p.x,y:p.y,born:t,radius:110});
      }
      const progress=t%.95/.45;
      if(progress<1)scene.shockwave={activeDuration:(1-progress)*.3,activeRadius:205*progress};
    }
    while(demoMines.length && t-demoMines[0].born>1.65)demoMines.shift();
    for(const m of demoMines){m.pulseTimer=t-m.born;m.armed=m.pulseTimer>.5;}
    if(phase===3)for(const dx of [-1,1]){
      const age=t%.9;
      scene.plasma.waves.push({x:p.x+dx*age*415,y:p.y,width:45,dirX:dx,dirY:0,life:1.8-2*age});
    }
    return scene;
  }
  function prepare(detail,inView){
    tier=detail;visible=inView;demo=game.state==='title';t=demo?game.attractTimer:game.runTime;
    level=getWeaponLevel;state=demo?showcase():weaponState;
    if(!demo)rupture();
    if(!game.player.alive)return;
    if(!demo)game.playerBullets.forEach(b=>shot(b));
    const mines=state.mines.placed;
    if(mines!==mineList){
      previous=[];detonations.length=0;mineList=mines;
    }
    // The simulation removes triggered mines immediately. Observe disappearance
    // of a still-live object rather than approximating its radius or trigger.
    for(const m of previous)if(m.armed && m.life>0 && !mines.includes(m)){
      detonations.push({x:m.x,y:m.y,radius:m.radius,start:t});
    }
    previous=mines.slice();
    for(const m of mines)if(visible(m))mine(m,level('mines'));
    for(let j=detonations.length-1;j>=0;j--){
      const d=detonations[j],age=(t-d.start)/.44;
      if(age>=1){detonations.splice(j,1);continue;}
      if(effects.flash)light(d.x,d.y,d.radius*(1-age),0x9a3b08);
    }
    for(const ex of state.missiles.explosions){
      if(!impacts.has(ex)){impacts.add(ex);sound('blast',level('missiles'));}
      if(effects.flash)light(ex.x,ex.y,ex.radius*ex.life/ex.maxLife,0xdb4805);
    }
    for(const seg of state.flame.trail)if(visible(seg))fire(seg,level('flame'));
    const l=level('lightning');
    for(const arc of state.lightning.arcs){
      const steps=5-tier*2;
      for(let i=1;i<=steps;i++){
        const f=i/steps;
        light(arc.x1+(arc.x2-arc.x1)*f,arc.y1+(arc.y2-arc.y1)*f,
          (24+l*5)*(.4+.6*arc.life/.15),l>=7?0x25074c:0x04346a);
      }
    }
    const orb=level('orbital');
    if(orb){
      const n=Math.min(2+Math.floor(orb/2),6),r=50+orb*5;
      for(let i=0;i<n;i++){
        const a=state.orbital.angle+i*tau/n;
        const x=game.player.x+r*cos(a),y=game.player.y+r*sin(a);
        light(x,y,24+orb,0x005b95);
        plate(x,y,4,13+orb,13+orb,7,0x0388ea,.34,a);
        dome(x,y,9,6+orb*.55,6+orb*.55,7,0xb5ffff,.53);
        for(let j=1;j<=6-tier*2;j++){
          const b=a-j*.085;
          box(game.player.x+r*cos(b),game.player.y+r*sin(b),3,4-j*.52,r*.072,1,0x00c9ee,.2,b);
        }
      }
    }
  }
  function irradiance(e){
    let amount=0;
    for(const a of state.lightning.arcs){
      const dx=a.x2-a.x1,dy=a.y2-a.y1;
      const u=Math.max(0,Math.min(1,((e.x-a.x1)*dx+(e.y-a.y1)*dy)/(dx*dx+dy*dy||1)));
      const d2=(e.x-a.x1-u*dx)**2+(e.y-a.y1-u*dy)**2;
      amount=Math.max(amount,(1-d2/7200)*a.life*3.5);
    }
    return amount*effects.flash;
  }
  function stroke(ctx,color,width,alpha){
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
    ctx.stroke();
  }
  function circle(ctx,x,y,r,color,width,alpha){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);
    stroke(ctx,color,width,alpha);
  }
  function bolt(ctx,a,l){
    const dx=a.x2-a.x1,dy=a.y2-a.y1,age=1-a.life/.15;
    const fade=(1-age)*(.9+effects.flash*.1*cos(t*111)), width=1.3+l*.25;
    const hue=['','#408eff','#289aff','#16acff','#08c5ff','#00edff','#4bfaff','#a574ff','#df66ff'][l];
    const points=[[a.x1,a.y1]];
    // Exactly the original ten jitter samples per live arc, in the same order.
    for(let j=1;j<6;j++){
      const f=j/6,r=12*(1-Math.abs(f-.5)*2);
      const jx=demo?r*sin(t*127+j*35):randF(-r,r);
      const jy=demo?r*cos(t*97+j*19):randF(-r,r);
      points.push([a.x1+dx*f+jx,a.y1+dy*f+jy]);
    }
    points.push([a.x2,a.y2]);
    ctx.beginPath();
    for(const [x,y] of points)ctx.lineTo(x,y);
    if(!tier)stroke(ctx,hue,width*5,fade*.12);
    stroke(ctx,hue,width*2.3,fade*.53);
    stroke(ctx,'white',width,fade);
    ctx.beginPath();
    for(let j=0;j<Math.max(1,l+1-tier*2);j++){
      const [x,y]=points[1+j%5],b=Math.atan2(dy,dx)+(j%2?-1:1)*(1+sin(t*81+j)*.38);
      const r=(12+l*3)*(1-.5*age);
      ctx.moveTo(x,y);
      ctx.lineTo(x+cos(b)*r*.52,y+sin(b)*r*.52);
      ctx.lineTo(x+cos(b+.34)*r*.74,y+sin(b+.34)*r*.74);
      ctx.lineTo(x+cos(b)*r,y+sin(b)*r);
    }
    stroke(ctx,hue,width*.82,fade*.76);
    stroke(ctx,'#e4faff',width*.33,fade*.91);
    sparks(ctx,a.x2,a.y2,age,22+l*2,hue,6+l);
  }
  function sparks(ctx,x,y,f,r,c,n){
    ctx.beginPath();
    for(let i=0;i<n-tier*2;i++){
      const a=i*2.4,d=(.12+f)*r*(.68+.3*sin(i*65));
      ctx.moveTo(x+d*cos(a),y+d*sin(a));
      ctx.lineTo(x+(d+6)*cos(a),y+(d+6)*sin(a));
    }
    stroke(ctx,c,2.2,1-f);
    stroke(ctx,'#fffdd2',.9,1-f);
  }
  function blast(ctx,d,f,l){
    const radius=d.radius*Math.min(1,f*1.48);
    circle(ctx,d.x,d.y,radius,'#ff5409',4+l*.7,(1-f)*.61);
    circle(ctx,d.x,d.y,radius,'#ffdf88',1.6,1-f);
    if(!tier)circle(ctx,d.x,d.y,radius*.78,'#ffa217',2,(1-f)*.6);
    if(f<.38 && effects.flash){
      ctx.globalAlpha=(.38-f)*effects.flash;ctx.fillStyle='#fff8b6';
      ctx.beginPath();ctx.arc(d.x,d.y,d.radius*.35,0,tau);ctx.fill();
    }
    sparks(ctx,d.x,d.y,f,d.radius,'#ff741a',9+l);
  }
  function overlay(ctx){
    if(!game.player.alive)return;
    ctx.save();
    ctx.lineJoin='round';
    for(const m of state.mines.placed){
      const pulse=.5+.5*sin(m.pulseTimer*6);
      circle(ctx,m.x,m.y,m.radius,m.armed?'#ff8626':'#c6d6dc',1.4,m.armed?.36+pulse*.22:.22);
      if(tier<2 && m.armed){
        ctx.setLineDash([5,17]);ctx.lineDashOffset=-t*19;
        circle(ctx,m.x,m.y,m.radius,'#ffd055',3,.36+pulse*.3);
        ctx.setLineDash([]);
      }
    }
    for(const d of detonations)blast(ctx,d,(t-d.start)/.44,level('mines'));
    for(const ex of state.missiles.explosions)blast(ctx,ex,1-ex.life/ex.maxLife,level('missiles'));
    const s=state.shockwave,p=game.player;
    if(s.activeDuration>0){
      const a=s.activeDuration/.3,l=level('shockwave');
      circle(ctx,p.x,p.y,s.activeRadius,'#14a8ff',5+l,a*.43);
      circle(ctx,p.x,p.y,s.activeRadius,'#d3fbff',1+l*.24,a);
      ctx.setLineDash([9,7]);
      circle(ctx,p.x,p.y,s.activeRadius*.88,'#66fcff',2,a*.7);
      ctx.setLineDash([]);
    }
    for(const w of state.plasma.waves){
      ctx.save();ctx.translate(w.x,w.y);ctx.rotate(Math.atan2(w.dirY,w.dirX));
      const l=level('plasma');
      for(let j=2-tier;j>=0;j--){
        ctx.beginPath();ctx.moveTo(-14-j*9,-w.width);
        ctx.quadraticCurveTo(22-j*9,0,-14-j*9,w.width);
        stroke(ctx,'#9b38ff',12+l,w.life*.22/(j+1));
        stroke(ctx,'#ec82ff',5+l*.65,w.life*.4/(j+1));
        stroke(ctx,'#fff0ff',2,w.life*.48/(j+1));
      }
      ctx.restore();
    }
    // The old attract renderer also sampled any arcs left from the last run.
    if(demo)for(let i=0;i<weaponState.lightning.arcs.length*10;i++)Math.random();
    for(const arc of state.lightning.arcs)bolt(ctx,arc,level('lightning'));
    if(!demo && game.smartBombFlash>0){
      const f=1-game.smartBombFlash/.4;
      const far=Math.hypot(game.width,game.height)/game.camZoom;
      const r=32+far*.78*(1-(1-f)**1.5);
      const alpha=1-f;
      if(effects.flash){
        const pulse=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r+14);
        pulse.addColorStop(0,'rgba(0,0,0,0)');
        pulse.addColorStop(.68,'rgba(0,120,255,.05)');
        pulse.addColorStop(.94,'rgba(33,208,255,.22)');
        pulse.addColorStop(1,'rgba(190,241,255,0)');
        ctx.globalAlpha=alpha*effects.flash;
        ctx.fillStyle=pulse;
        ctx.fillRect(p.x-r-14,p.y-r-14,2*r+28,2*r+28);
        circle(ctx,p.x,p.y,r+6,'#ff3d86',4,.8*alpha*effects.flash);
        circle(ctx,p.x,p.y,r-6,'#00f2ff',6,.9*alpha*effects.flash);
      }
      circle(ctx,p.x,p.y,r,'#eaffff',3,alpha);
      circle(ctx,p.x,p.y,r*.6,'#16efff',2,.75*alpha);
      ctx.beginPath();
      const n=54-tier*18;
      for(let i=0;i<n;i++){
        const a=tau*i/n,d=r*(.9+.07*sin(i*7));
        ctx.moveTo(p.x+cos(a)*d,p.y+sin(a)*d);
        ctx.lineTo(p.x+cos(a)*(r+12),p.y+sin(a)*(r+12));
      }
      stroke(ctx,'#cbfbff',2,.7*alpha);
    }
    if(!demo && stompyActive){
      const age=30-stompyTimer;
      for(let j=0;j<3-tier;j++){
        const f=(age-.1*j)/.85;
        if(f>=0 && f<1)circle(ctx,p.x,p.y,54+f*220,'#ffb225',5-j,(1-f)*.72);
      }
      if(age<1.38){
        ctx.globalAlpha=Math.min(1,(1.38-age)*4);
        ctx.font='bold 21px "Press Start 2P", monospace';
        ctx.lineWidth=7;ctx.strokeStyle='#150c15';ctx.fillStyle='#ffdb38';
        ctx.textAlign='center';
        ctx.strokeText('STOMPY!',p.x,p.y+73);
        ctx.fillText('STOMPY!',p.x,p.y+73);
      }
    }
    ctx.restore();
  }
  return {prepare,irradiance,overlay,sound};
}
