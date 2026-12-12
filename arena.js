// Prototype: a second canvas under the original 2D HUD. Nothing here advances
// the simulation. All positions, including light sources, come from game.js.
function createArena(overlay) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true });
  if (!gl) return null;
  const options = new URLSearchParams(location.search);
  const tiers = ['high', 'medium', 'low'];
  const forced = tiers.indexOf(options.get('quality'));
  let tier = Math.max(0, forced), failed = false;
  // Adaptive quality. Effects stay on unless frames are slow for a sustained stretch:
  // - ignore the first seconds of each stretch of play (run start, resume, level-up),
  // - judge "slow" against this device's own refresh rate, measured outside gameplay,
  //   so a 30 fps cap (e.g. iPhone Low Power Mode) is not mistaken for overload,
  // - step down one tier only after three slow 2-second windows in a row,
  // - step back up after ~8 s of smooth frames; if the higher tier fails again
  //   within 20 s, stay at the lower tier for the rest of the session.
  const governor = createQualityGovernor(forced >= 0);
  const tau = 2 * Math.PI;
  const screen = `#version 300 es
    out vec2 uv;
    void main() {
      uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
      gl_Position = vec4(uv*2.0-1.0,0,1);
    }`;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    const u = {};
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  const floor = program(screen, `#version 300 es
    precision highp float;
    in vec2 uv;
    uniform vec4 view;
    uniform vec2 size;
    out vec4 frag;
    void main() {
      vec2 p=view.xy+vec2(uv.x,1.-uv.y)*view.zw;
      vec2 d=min(p,size-p);
      float edge=min(d.x,d.y);
      vec2 tile=floor(p/128.);
      vec2 cell=abs(mod(p,128.)-64.);
      float outer=max(cell.x,cell.y);
      float inner=min(cell.x,cell.y);
      float noise=fract(dot(tile,vec2(.219,.631)));
      vec3 c=mix(vec3(.021,.033,.071),vec3(.031,.05,.094),noise*.42+.3);
      c+=vec3(.005,.011,.021)*(1.-outer/64.);
      c*=1.-.28*smoothstep(61.,64.,outer);
      c+=vec3(.009,.023,.036)*(1.-smoothstep(.2,1.3,abs(outer-62.)));
      if(outer>60. && inner<5.) c+=vec3(.008,.044,.061);
      if(outer>61. && inner>61.) c+=vec3(.01,.07,.09);
      if(outer<4. && inner<1.) c+=vec3(.016,.031,.044);
      c*=1.-.82*dot(uv-.5,uv-.5);
      if(edge<0.) c=vec3(.004,.01,.024);
      if(edge<20. && edge>6.) c+=vec3(.04,.16,.21)*step(.5,fract((p.x+p.y)/25.));
      c+=vec3(.02,.86,1.)*(1.-smoothstep(1.,3.,abs(edge-3.))+.24*exp(-.04*abs(edge)));
      frag=vec4(c,1);
    }`);
  // Orthographic camera, 60 degrees above the floor. Divide the projected
  // vertical axis by sin(60) so XY floor angles and the original HUD coincide.
  const mesh = program(`#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 origin;
    layout(location=3) in vec3 extent;
    layout(location=4) in vec4 tint;
    layout(location=5) in vec2 rot;
    uniform vec4 view;
    out vec3 color;
    out vec2 coord;
    void main(){
      mat2 r=mat2(rot.x,rot.y,-rot.y,rot.x);
      vec3 v=point*extent;
      vec3 pos=origin+vec3(r*v.xy,v.z);
      vec3 n=normalize(vec3(r*(normal.xy/extent.xy),normal.z/extent.z));
      vec2 plane=pos.xy-vec2(0.,pos.z*.57735027);
      vec2 clip=((plane-view.xy)/view.zw-.5)*vec2(2.,-2.);
      gl_Position=vec4(clip,.8-(pos.y*.5+pos.z*.8660254)/1800.,1.);
      float key=max(dot(n,vec3(-.51,.27,.81)),0.);
      float rim=max(dot(n,vec3(.53,-.82,.24)),0.);
      float spec=pow(max(dot(n,vec3(-.29,.43,.855)),0.),12.);
      color=tint.rgb*(.24+.81*key+.42*rim+tint.a)+vec3(.08,.16,.24)*rim+vec3(.14)*spec;
      if(tint.a<0.)color=tint.rgb;
      coord=point.xy*2.;
    }`, `#version 300 es
    precision highp float;
    in vec3 color;
    in vec2 coord;
    uniform int pass;
    out vec4 frag;
    void main(){
      float falloff=max(0.,1.-dot(coord,coord));
      if(pass==1)frag=vec4(vec3(.003,.006,.018),.87*falloff);
      else if(pass==2)frag=vec4(color*falloff*falloff*falloff,1.);
      else frag=vec4(color,1.);
    }`);
  // Downsample highlights, then gather a small Gaussian-like kernel at
  // quarter resolution. Only the world blooms; HUD text stays sharp.
  const blur = program(screen, `#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D scene;
    uniform vec2 stepUV;
    out vec4 frag;
    void main(){
      vec3 sum=vec3(0);
      for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
        vec2 d=vec2(i,j);
        vec3 c=texture(scene,uv+d*stepUV).rgb;
        sum+=max(c-.43,0.)*exp(-dot(d,d)*.28);
      }
      frag=vec4(sum*.15,1);
    }`);
  const composite = program(screen, `#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D scene;
    uniform sampler2D glow;
    out vec4 frag;
    void main(){
      frag=vec4(texture(scene,uv).rgb+texture(glow,uv).rgb,1);
    }`);

  // A few immutable meshes, each with a reusable stream of transforms/materials.
  let charge=0;
  function batch(vertices, pass = 0) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    function attrib(i, n, stride, offset, divisor) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset*4);
      gl.vertexAttribDivisor(i,divisor);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    attrib(0,3,6,0,0); attrib(1,3,6,3,0);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    attrib(2,3,12,0,1); attrib(3,3,12,3,1); attrib(4,4,12,6,1); attrib(5,2,12,10,1);
    let stream = new Float32Array(12*256), offset = 0;
    function add(x,y,z,w,d,h,rgb,emission=0,angle=0) {
      if(offset===stream.length) {
        const bigger=new Float32Array(stream.length*2);
        bigger.set(stream); stream=bigger;
      }
      stream[offset++]=x; stream[offset++]=y; stream[offset++]=z;
      stream[offset++]=w; stream[offset++]=d; stream[offset++]=h;
      stream[offset++]=(rgb>>16)/255+charge*.17;
      stream[offset++]=((rgb>>8)&255)/255+charge*.46;
      stream[offset++]=(rgb&255)/255+charge; stream[offset++]=emission;
      stream[offset++]=Math.cos(angle); stream[offset++]=Math.sin(angle);
    }
    add.flush=()=>{
      if(!offset)return;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,stream,gl.STREAM_DRAW,0,offset);
      gl.uniform1i(mesh.u.pass,pass);
      gl.drawArraysInstanced(gl.TRIANGLES,0,vertices.length/6,offset/12);
      offset=0;
    };
    return add;
  }
  function solid(sides, taper=1) {
    const v=[];
    const radius=sides===4?Math.SQRT1_2:.5;
    function point(i,z,r){
      const a=(i+.5)*tau/sides;
      return [Math.cos(a)*radius*r,Math.sin(a)*radius*r,z];
    }
    for(let i=0;i<sides;i++){
      const a=point(i,-.5,1), b=point(i+1,-.5,1), c=point(i+1,.5,taper), d=point(i,.5,taper);
      for(const p of [a,b,c,a,c,d])v.push(...p,a[0]+b[0],a[1]+b[1],.5*(1-taper));
      for(const p of [d,c,[0,0,.5]])v.push(...p,0,0,1);
    }
    return batch(v);
  }
  const plane=[];
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])plane.push(x/2,y/2,0,0,0,1);
  const shade=batch(plane,1), spill=batch(plane,2);
  const box=solid(4), plate=solid(8,.82), spike=solid(5,.02), dome=solid(8,.41);
  function light(x,y,r,color){spill(x,y,0,r*2,r*2,1,color,-1);}
  function shadow(x,y,w){shade(x+3,y+3,0,w*1.55,w*1.18,1,0,-1);}
  const arsenal=createArsenal({box,plate,spike,dome,light,shadow});
  const metal=0x273049, dark=0x101628, white=0xdffaff, cyan=0x00dcff, pink=0xff174f;
  function walker(x,y,s,c,step,heavy=false){
    for(const side of [-1,1]){
      box(x+side*s*.24,y+side*step,s*.13,s*.31,s*.46,s*.27,metal);
      box(x+side*s*.24,y+side*step+s*.14,s*.22,s*.28,s*.16,s*.11,c,.3);
      plate(x+side*s*.57,y-side*step,s*.67,s*.35,s*.45,s*.58,c);
      box(x+side*s*.58,y-side*step+s*.08,s*.4,s*.26,s*.33,s*.32,dark);
      if(heavy)box(x+side*s*.59,y,s*.99,s*.34,s*.34,s*.14,0xe1efd0);
    }
    plate(x,y,s*.64,s*.98,s*.72,s*.8,c);
    box(x,y+s*.34,s*.72,s*.64,s*.075,s*.31,dark);
    box(x,y+s*.395,s*.75,s*.43,s*.09,s*.1,white,1);
    box(x,y-s*.07,s*1.12,s*.55,s*.43,s*.24,c,.32);
    box(x,y+s*.08,s*1.25,s*.4,s*.13,s*.04,heavy?0xffed45:white,1);
  }
  function robot(e,t) {
    const x=e.x,y=e.y, s=e.size;
    const flash=e.special._flashTimer>0;
    const c=flash?white:parseInt(e.color.slice(1),16);
    const step=Math.sin(t*12+x*.035)*s*.115;
    if(e.spawnTimer>0){
      const f=1-e.spawnTimer/.6;
      for(let i=0;i<6;i++){
        const a=i*tau/6+t*4;
        box(x+Math.cos(a)*s*(1.6-f),y+Math.sin(a)*s*(1.6-f),s*f,4,4,5,c,.8,a);
      }
      return;
    }
    shadow(x,y,s*1.35);
    switch(e.type){
      case 'grunt':
        walker(x,y,17,c,step);
        box(x,y-2,25,2,2,7,dark);
        box(x,y-2,29,4,4,4,pink,1);
        break;
      case 'hulk':
        walker(x,y,34,c,step,true);
        box(x,y+4,35,21,4,6,dark);
        box(x,y+5,38,16,3,2,0xffea39,.85);
        break;
      case 'electrode':
        plate(x,y,2,23,23,4,dark);
        for(let j=0;j<2;j++)box(x,y,6,23,5,6,c,.55,Math.PI*(.25+j*.5));
        spike(x,y,12,8,8,13,0xffcd58,.65);
        break;
      case 'spheroid': {
        const z=14+Math.sin(t*4)*3;
        plate(x,y,z,44,32,7,c);
        dome(x,y,z+7,24,23,16,0x688aff,.2);
        for(let i=0;i<5;i++)plate(x+Math.cos(t+i*tau/5)*16,y+Math.sin(t+i*tau/5)*11,z+5,5,5,3,cyan,1);
        break;
      }
      case 'enforcer':
        for(const side of [-1,1])box(x+side*9,y,11,6,23,6,c,.35,side*.57);
        spike(x,y,15,19,20,21,white);
        plate(x,y+5,14,9,10,4,0xff7825,1);
        break;
      case 'quark':
        for(let i=0;i<3;i++){
          const a=e.special.spinAngle+i*tau/3;
          box(x+Math.cos(a)*11,y+Math.sin(a)*11,15,17,9,14,c,.4,a+.65);
        }
        dome(x,y,19,18,18,17,0xffb821,.85);
        break;
      case 'tank': {
        const a=e.special.turretAngle;
        for(const side of [-1,1]){
          box(x+side*15,y,6,9,36,11,metal);
          for(let j=-1;j<=1;j++)box(x+side*15,y+j*11,12,9,5,3,c);
        }
        box(x,y,10,24,27,13,c);
        plate(x,y,18,22,22,10,metal);
        box(x+Math.cos(a)*13,y+Math.sin(a)*13,22,29,6,6,0xffc826,.34,a);
        break;
      }
      case 'brain':
        for(let i=-1;i<=1;i++)for(const side of [-1,1]){
          dome(x+side*7,y+i*8,21-Math.abs(i)*3,17,15,17,c,.2);
          box(x+side*8,y+i*8,30-Math.abs(i)*3,9,3,2,0xff88ef,.65);
        }
        for(let i=-1;i<=1;i++)box(x+i*9,y+11,8,4,19,6,0xf631e0,.8,Math.sin(t*4+i)*.34);
        plate(x,y+10,18,10,9,7,white,.9);
        break;
      case 'prog':
        for(const side of [-1,1])box(x+side*6,y,7,5,18,9,0xee1646,.3,side*.5);
        dome(x,y,16,15,15,15,0x9a1936);
        box(x+Math.sin(t*26)*3,y+4,20,18,3,3,0xff3c79,1);
        break;
    }
  }
  function ring(x,y,r,c,width,parts=24){
    for(let i=0;i<parts;i++){
      const a=tau*i/parts;
      box(x+Math.cos(a)*r,y+Math.sin(a)*r,.6,width,r*tau/parts+.5,1,c,.5,a);
    }
  }
  function survivor(h,t){
    const {x,y}=h;
    const coat=h.type==='mommy'?0xff70a8:h.type==='daddy'?0x6390ff:0xffcf23;
    const stride=Math.sin(t*9+x)*2;
    shadow(x,y,23);
    ring(x,y,20+Math.sin(t*4+x),h.panicTimer>0?0xe4ff56:0x25f68a,1.6,18);
    for(const side of [-1,1]){
      box(x+side*4,y+stride*side,5,5,7,10,0x526892);
      box(x+side*8,y-stride*side,11,4,6,10,0xffbc86);
    }
    plate(x,y,13,16,13,14,coat,.1);
    plate(x,y,23,13,13,10,0xffc48f);
    dome(x,y-2,28,15,13,7,h.type==='mikey'?0xf68832:0x4f2741);
    box(x,y-20,8,13,4,2,0x3fff9a,.9);
    box(x,y-20,8,4,13,2,0x3fff9a,.9);
  }
  function colossus(x,y){
    const age=30-stompyTimer, moving=Math.hypot(Input.moveX,Input.moveY)>.01;
    const gait=moving?Math.sin(game.runTime*tau):0;
    const dip=9*Math.exp(-age*4)*Math.sin(age*20)-4*Math.abs(gait);
    const z=53+dip;
    for(const side of [-1,1]){
      const stride=gait*side, footX=x+side*23, footY=y+18+stride*16;
      const lift=Math.max(0,stride)*17;
      shadow(footX,footY,32);
      box(footX,footY,10+lift,29,38,19,dark);
      box(footX,footY+8,19+lift,28,23,13,0xe87505);
      box(footX,footY+17,25+lift,21,4,3,0xffda37,.4);
      plate(footX,footY-8,30+lift,24,28,22,metal);
      const arm=x+side*49, ay=y-stride*11;
      box(arm,ay+8,32+dip,25,33,31,0xb05008);
      box(arm,ay+23,28+dip,27,19,23,metal);
      for(let j=-1;j<=1;j++)box(arm+7*j,ay+25,39+dip,5,13,6,0xed9412);
      plate(arm,ay,z+5,35,40,44,0xff9905);
      box(arm,ay,z+28,23,24,6,0x293549);
      for(let j=-1;j<=1;j++)box(arm,ay+j*7,z+32,18,3,3,0xff7812,.55);
      plate(x+side*27,y-19,z+15,15,16,35,metal);
      dome(x+side*27,y-19,z+34,10,11,6,0xff5200,.8);
    }
    plate(x,y,z,81,56,51,0xf57c04);
    box(x,y+19,z+16,53,13,22,dark);
    for(const side of [-1,1])box(x+side*18,y+18,z+29,37,8,6,0xffcb24,.2,-side*.36);
    plate(x,y+19,z+30,17,15,8,white,.8);
    plate(x,y-4,z+33,42,37,24,0xffb513);
    box(x,y+3,z+44,36,13,7,0x230f18);
    for(const side of [-1,1])box(x+side*8,y+4,z+48,13,4,3,0xff2810,1,-side*.18);
    if(age<.72){
      const f=age/.72;
      for(let j=0;j<28-tier*10;j++){
        const a=j*2.4,r=42+f*(80+32*Math.sin(j*17)),size=7*(1-f);
        box(x+Math.cos(a)*r,y+Math.sin(a)*r,2+Math.sin(f*Math.PI)*32,
          size,size,size,j%3?metal:0xff9621,.1,a+f*8);
        if(tier===0)light(x+Math.cos(a)*r,y+Math.sin(a)*r,26*(1-f),0x382315);
      }
    }
  }
  function hero(p,t){
    const {x,y,facing:a}=p;
    const pulse=Math.sin(t*6);
    const giant=stompyActive && game.state!=='title';
    const size=giant?76:23;
    const col=giant?0xffb01a:cyan;
    shadow(x,y,size*1.6);
    ring(x,y,size*1.13+pulse,p.dashCooldown<=0?0xffcd34:cyan,2,32);
    light(x,y,size*2.4,giant?0x834200:0x006c99);
    if(giant){
      colossus(x,y);
    }else{
      for(const side of [-1,1]){
        box(x+side*6,y+side*Math.sin(t*13)*2,4,8,11,8,metal);
        plate(x+side*12,y,13,10,16,12,col,.17);
        box(x+side*12,y,20,4,10,2,white,.9);
      }
      plate(x,y,13,20,20,18,white);
      dome(x,y,25,18,18,12,p.iframes>0&&pulse>0?white:0x007ccc);
      plate(x,y+4,28,14,9,6,dark);
      box(x,y+6,31,10,3,2,cyan,1);
    }
    const dirX=Math.cos(a), dirY=Math.sin(a);
    box(x+dirX*size*.74,y+dirY*size*.74,12,size*.93,7,7,metal,.2,a);
    box(x+dirX*size*1.18,y+dirY*size*1.18,12,8,7,6,col,1,a);
    for(const side of [-1,1]){
      box(x+dirX*size*1.55-dirY*side*3,y+dirY*size*1.55+dirX*side*3,2,10,3,2,white,1,a-side*.75);
    }
  }

  const target=()=>({f:gl.createFramebuffer(),tex:gl.createTexture()});
  const scene=target(), highlights=target(), depth=gl.createRenderbuffer();
  function allocate(out,w,h,withDepth){
    gl.bindTexture(gl.TEXTURE_2D,out.tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
      [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.bindFramebuffer(gl.FRAMEBUFFER,out.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out.tex,0);
    if(withDepth){
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete');
  }
  let oldTier=-1;
  function render(sx,sy){
    const ratio=Math.min(devicePixelRatio||1,[1.5,1,.72][tier],Math.sqrt(2200000/(game.width*game.height)));
    const w=Math.max(1,Math.round(game.width*ratio)),h=Math.max(1,Math.round(game.height*ratio));
    const bw=Math.max(1,w>>2),bh=Math.max(1,h>>2);
    const bloom=tier===0;
    gl.activeTexture(gl.TEXTURE0);
    if(w!==canvas.width || h!==canvas.height || tier!==oldTier){
      canvas.width=w;canvas.height=h;
      if(bloom){allocate(scene,w,h,true);allocate(highlights,bw,bh,false);}
      oldTier=tier;
    }
    const left=game.camX-sx,top=game.camY-sy,vw=game.width/game.camZoom,vh=game.height/game.camZoom;
    const visible=e=>e.x>=left-100 && e.y>=top-100 && e.x<=left+vw+100 && e.y<=top+vh+100;
    const t=game.time;
    arsenal.prepare(tier,visible);
    for(const e of game.enemies)if(e.active && visible(e)){
      charge=arsenal.irradiance(e);
      robot(e,t);
      charge=0;
    }
    for(const h of game.humans)if(h.alive && visible(h))survivor(h,t);
    if(game.player.alive)hero(game.player,t);
    if(game.state!=='title')game.gems.forEach(g=>{
      if(!visible(g))return;
      const c=parseInt(g.color.slice(1),16);
      spike(g.x,g.y,6,g.size*2,g.size*2,10,c,.58,t*2);
      light(g.x,g.y,14,c&0x3f3f3f);
    });
    if(game.state!=='title')game.enemyBullets.forEach(b=>{if(visible(b))light(b.x,b.y,30,0xe6420a);});
    // Several dozen particles can start on the same pixel. Limit additive
    // spill locally instead of turning every detonation into a white disc.
    const litCells=new Set();
    particles.forEach(p=>{
      if(litCells.size<[96,48,20][tier] && p.life>p.maxLife*.5 && visible(p)){
        const cell=Math.floor(p.x/24)+128*Math.floor(p.y/24);
        if(litCells.has(cell))return;
        litCells.add(cell);
        light(p.x,p.y,18+p.life*30,0x301404);
      }
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER,bloom?scene.f:null);
    gl.viewport(0,0,w,h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(floor.p);
    gl.uniform4f(floor.u.view,left,top,vw,vh);
    gl.uniform2f(floor.u.size,WORLD_W,WORLD_H);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(mesh.p);
    gl.uniform4f(mesh.u.view,left,top,vw,vh);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    shade.flush();
    gl.blendFunc(gl.ONE,gl.ONE);
    spill.flush();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    box.flush();plate.flush();spike.flush();dome.flush();
    gl.disable(gl.DEPTH_TEST);
    // Use Stompy's elapsed seconds rather than the legacy 60 Hz flash ticks.
    // Add light after drawing armor but before bloom, never over the UI.
    if(stompyActive && game.state==='playing' && stompyTimer>29.84 && effects.flash){
      const f=1-(30-stompyTimer)/.16;
      const {x,y}=game.player;
      light(x,y-15,238-41*f,0xb2680e);
      light(x,y-15,76,0x99764d);
      gl.enable(gl.BLEND);
      gl.blendColor(0,0,0,f*f*effects.flash);
      gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE);
      spill.flush();
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    if(bloom){
      gl.bindFramebuffer(gl.FRAMEBUFFER,highlights.f);
      gl.viewport(0,0,bw,bh);
      gl.useProgram(blur.p);
      gl.bindTexture(gl.TEXTURE_2D,scene.tex);
      gl.uniform2f(blur.u.stepUV,3/w,3/h);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,w,h);
      gl.useProgram(composite.p);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,highlights.tex);
      gl.uniform1i(composite.u.glow,1);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    if(gl.isContextLost())throw Error('Context lost');
  }
  function disable(){
    failed=true;
    canvas.remove();
    arena=null;
  }
  canvas.addEventListener('webglcontextlost',disable);
  canvas.id='arena3d';
  canvas.style.cssText='position:absolute;inset:0;pointer-events:none;image-rendering:auto;display:none';
  overlay.style.position='relative';
  overlay.before(canvas);
  return {
    sound:arsenal.sound,
    weapons:arsenal.overlay,
    get quality(){return tiers[tier];},
    frame(delta){
      if(failed)return;
      const showing=['playing','paused','levelup','highscore_entry','gameover'].includes(game.state)
        || (game.state==='title' && game.attractPhase===1);
      // Refresh rate is sampled only on screens without the 3D arena.
      tier=governor.update(tier,delta,game.state==='playing' && !document.hidden,!showing && !document.hidden);
      if(!showing){canvas.style.display='none';return;}
    },
    get governor(){return governor.debug();},
    draw(sx,sy){
      try{
        render(sx,sy);
        canvas.style.display='block';
        return true;
      }catch(error){
        console.warn('3D rendering failed; switching to 2D.',error);
        disable();
        return false;
      }
    },
    finishEnemies(){
      // Match drawEnemies' per-frame flash decay and shared RNG consumption.
      for(const e of game.enemies){
        if(!e.active || e.spawnTimer>0)continue;
        if(e.special._flashTimer>0)e.special._flashTimer-=1/60;
        if(e.type==='prog'){
          if(Math.sin(e.special.glitchTimer*15)>.7)randF(-4,4);
          if(Math.random()<.3)randF(-e.size,e.size);
        }
      }
    }
  };
}

// Pure timing logic so it can be tested without WebGL. All timing comes from frame
// deltas (milliseconds), never the wall clock.
function createQualityGovernor(locked) {
  const WINDOW_MS = 2000;      // judgement window length
  const GRACE_MS = 3000;       // ignore frames at the start of each stretch of play
  const SLOW_SHARE = 0.25;     // a window is slow if a quarter of its frames are slow
  const SMOOTH_SHARE = 0.05;   // and smooth if almost none are
  const DOWN_AFTER = 3, UP_AFTER = 4, RELAPSE_MS = 20000;
  const idle = [];             // recent frame times outside gameplay (refresh estimate)
  let clock = 0, playedThisStretch = -1, frames = 0, slow = 0, elapsed = 0, slowRun = 0, smoothRun = 0;
  let floor = 0, raisedAt = -Infinity, raisedTo = -1;
  function refresh() {
    if (idle.length < 20) return 1000 / 60;
    const sorted = idle.slice().sort((a, b) => a - b);
    return Math.min(1000 / 24, Math.max(1000 / 240, sorted[sorted.length >> 1]));
  }
  function resetWindow() { frames = 0; slow = 0; elapsed = 0; }
  return {
    update(tier, delta, playing, sampleRefresh) {
      if (locked || !(delta > 0) || delta > 500) { if (!playing) playedThisStretch = -1; return tier; }
      clock += delta;
      const now = clock;
      if (!playing) {
        if (sampleRefresh) { idle.push(delta); if (idle.length > 120) idle.shift(); }
        playedThisStretch = -1; resetWindow(); slowRun = 0; smoothRun = 0;
        return tier;
      }
      playedThisStretch = playedThisStretch < 0 ? 0 : playedThisStretch + delta;
      if (playedThisStretch < GRACE_MS) return tier;
      frames++; elapsed += delta;
      if (delta > Math.max(21, refresh() * 1.5)) slow++;
      if (elapsed < WINDOW_MS || frames < 30) return tier;
      const share = slow / frames;
      resetWindow();
      if (share > SLOW_SHARE) { slowRun++; smoothRun = 0; }
      else if (share < SMOOTH_SHARE) { smoothRun++; slowRun = 0; }
      else { slowRun = 0; smoothRun = 0; }
      if (slowRun >= DOWN_AFTER && tier < 2) {
        // A tier we just climbed back to failed again: keep the lower tier from now on.
        if (tier === raisedTo && now - raisedAt < RELAPSE_MS) floor = Math.max(floor, tier + 1);
        slowRun = 0; smoothRun = 0;
        return tier + 1;
      }
      if (smoothRun >= UP_AFTER && tier > floor) {
        smoothRun = 0; slowRun = 0; raisedAt = now; raisedTo = tier - 1;
        return tier - 1;
      }
      return tier;
    },
    debug() { return { refreshMs: +refresh().toFixed(2), floor, slowRun, smoothRun }; },
  };
}
