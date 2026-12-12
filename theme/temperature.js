// Illustrative temperature field on a thin plate. Each source is a Gaussian
// pulse. As its squared width grows, its peak falls in inverse proportion.
// Staggering the heat input and fading its tail keeps the loop continuous.
const spectrum=[[20,64,101],[29,123,158],[55,174,186],[150,217,208],[255,228,156],[255,169,88],[249,102,62],[194,50,42]];
const sources=[[.35,.30,.195],[.715,.48,.53],[.36,.735,.86]];
function thermalPulses(phase) {
  function ease(t) {t=clamp(t,0,1);return t*t*(3-2*t);}
  return sources.map(([u,v,offset])=>{
    const age=(phase+offset)%1;
    const input=ease(age/.20)*(1-ease((age-.66)/.34));
    const dt=age-.18;
    const area=.026+.066*(dt+Math.sqrt(dt*dt+.0036));
    return [u,v,1/area,.029*input/area];
  });
}
// First reflected images approximate a plate whose perimeter stays cool.
function profileAt(s,c,q) {
  const d=s-c,lo=s+c,hi=lo-2;
  return Math.max(0,Math.exp(-q*d*d)-Math.exp(-q*lo*lo)-Math.exp(-q*hi*hi));
}
function sample(u,v,pulses) {
  let t=0;
  for(const [x,y,q,amplitude] of pulses)t+=amplitude*profileAt(u,x,q)*profileAt(v,y,q);
  return t;
}
function color(t,shade=1) {
  const p=clamp(t,0,.999)*(spectrum.length-1),i=Math.floor(p);
  return 'rgb('+spectrum[i].map((x,j)=>Math.round(shade*(x+(spectrum[i+1][j]-x)*(p-i)))).join(',')+')';
}

// Orthographic camera calibrated to match the static first frame exactly.
// Rotate the horizontal basis in 3D, then tilt it about the screen's x axis.
const defaultPitch = Math.asin(.418);
const depthU=105/Math.sin(defaultPitch), depthV=141/Math.sin(defaultPitch);
// Frame the longest diagonal at every azimuth to avoid zooming in and out
// during a turn. The initial projection must still match the static poster.
const diameter=Math.max(Math.hypot(334+257,depthU-depthV), Math.hypot(334-257,depthU+depthV));
const clamp = (value,lo,hi) => Math.min(hi,Math.max(lo,value));
function makeView(yaw=0, pitch=defaultPitch, zoom=1) {
  pitch=clamp(pitch,.17,1.33);
  zoom=clamp(zoom,.65,2);
  const c=Math.cos(yaw), s=Math.sin(yaw);
  const tilt=Math.sin(pitch), vertical=Math.cos(pitch)/Math.cos(defaultPitch);
  const dx=334*c-depthU*s, dy=-257*c-depthV*s;
  const du=(334*s+depthU*c)*tilt, dv=(-257*s+depthV*c)*tilt;
  const scale=zoom*Math.min(1,213/(diameter*tilt/2+76*vertical));
  const xu=dx*scale, xv=dy*scale, yu=du*scale, yv=dv*scale, zScale=vertical*scale;
  function project(u,v,z=0) {
    return [324.5+xu*(u-.5)+xv*(v-.5),235+yu*(u-.5)+yv*(v-.5)-zScale*(z-64)];
  }
  return {yaw,pitch,zoom,scale,xu,xv,yu,yv,zScale,project};
}
const initialView=makeView();

// Keep the same pulses and camera on devices without WebGL.
function canvasSurface(canvas) {
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.scale(canvas.width/650,canvas.height/470);
  ctx.lineJoin='round';
  return (pulses,view)=>{
    const {xu,xv,project}=view;
    const n=48;
    ctx.clearRect(0,0,650,470);
    function patch(points,fill) {
      ctx.beginPath();
      for(const point of points)ctx.lineTo(...point);
      ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=fill;
      ctx.lineWidth=.72;ctx.fill();ctx.stroke();
    }
    let back;
    for(let j=0;j<=n;j++){
      const v=xu<0?1-j/n:j/n;
      const row=[];
      for(let i=0;i<=n;i++){
        const u=xv>0?1-i/n:i/n;
        const t=sample(u,v,pulses);
        const point={t,top:project(u,v,177*t),base:project(u,v,-12)};
        row.push(point);
        if(!i||!j)continue;
        const a=back[i-1],b=back[i],c=point,d=row[i-1];
        patch([a.top,b.top,c.top,d.top],color((a.t+b.t+c.t+d.t)/4,1+(a.t-c.t)*.64));
        if(i===n)patch([b.top,c.top,c.base,b.base],'#25647c');
        if(j===n)patch([c.top,d.top,d.base,c.base],'#46869a');
        if(!(i%2&&j%2)){
          ctx.beginPath();
          if(i%2===0){ctx.moveTo(...b.top);ctx.lineTo(...c.top);}
          if(j%2===0){ctx.moveTo(...d.top);ctx.lineTo(...c.top);}
          ctx.strokeStyle='#e4ffff44';ctx.stroke();
        }
      }
      back=row;
    }
  };
}

// Invert the screen projection at each height along the viewing ray.
// Clip the ray to the unit square, then find its first hit from above so
// a ridge in front obscures points behind it, including after a full turn.
function pickPoint(x, y, pulses, view) {
  const {xu,xv,yu,yv,zScale,project}=view;
  const [x0,y0]=project(0,0);
  const det=xu*yv-xv*yu;
  const u0=((x-x0)*yv-(y-y0)*xv)/det;
  const v0=((y-y0)*xu-(x-x0)*yu)/det;
  const du=-xv*zScale*177/det, dv=xu*zScale*177/det;
  let near=1.2, far=0;
  for(const [start,delta] of [[u0,du],[v0,dv]]) {
    if (Math.abs(delta)<1e-10) {
      if (start< -1e-10 || start>1+1e-10) return null;
      continue;
    }
    const a=-start/delta, b=(1-start)/delta;
    near=Math.min(near,Math.max(a,b));
    far=Math.max(far,Math.min(a,b));
  }
  if (near<far-1e-10) return null;
  const residual = h => h-sample(u0+h*du,v0+h*dv,pulses);
  const hit = h => ({u:clamp(u0+du*h,0,1), v:clamp(v0+dv*h,0,1)});
  // Subdivide more finely when a shallow ray crosses several peaks.
  const steps=Math.ceil(256+640*(near-far)*Math.hypot(du,dv));
  let closest=near, gap=Infinity;
  let high=near, previous=residual(high);
  if (Math.abs(previous)<1e-10) return hit(high);
  for(let i=1;i<=steps;i++) {
    let low=near-(near-far)*i/steps;
    const next=residual(low);
    if (Math.abs(next)<1e-10) return hit(low);
    if (previous*next<0) {
      for(let k=0;k<12;k++) {
        const mid=(low+high)/2;
        if (previous*residual(mid)>0) high=mid;
        else low=mid;
      }
      return hit(high);
    }
    if (Math.abs(next)<gap) {gap=Math.abs(next);closest=low;}
    previous=next;
    high=low;
  }
  // A ray tangent to a peak may touch without a change of sign.
  return gap*zScale*177<.01 ? hit(closest) : null;
}

function setupInteraction(field,requestDraw) {
  const surface = field.querySelector('.surface');
  const overlay = field.querySelector('.probe');
  const tip = overlay.querySelector('.probe-tip');
  const guide = overlay.querySelector('path');
  const base = overlay.querySelector('ellipse');
  const note = field.querySelector('.probe-readout');
  const reading = note.querySelector('span');
  const coordinates = note.querySelector('small');
  const hint = field.querySelector('.probe-help');
  const callout=field.querySelector('.callout');
  const leader=callout.querySelector('path');
  const dot=callout.querySelector('circle');
  const caption=callout.querySelector('text');
  let labeledSource, right;
  function explain(phase) {
    // Follow one injection, then fade out before the next. Use the same
    // projected position as the probe and yield to direct exploration.
    let age=1,source;
    for(const spot of sources){
      const at=(phase+spot[2])%1;
      if(at<age){age=at;source=spot;}
    }
    const [u,v]=source;
    const [x,y]=view.project(u,v,177*sample(u,v,pulses));
    const opacity=clamp(Math.min((age-.075)/.045,(.329-age)/.05,(y-39)/35),0,1);
    if(!opacity||x<0||x>650||y>470){callout.style.opacity='0';return;}
    callout.style.opacity=opacity;
    if(labeledSource!==source||drag){
      labeledSource=source;
      right=x>355;
    }
    const tx=right?580:70;
    const anchor=right?tx-115:tx+115;
    const ty=65;
    caption.setAttribute('text-anchor',right?'end':'start');
    caption.setAttribute('x',tx);
    caption.setAttribute('y',ty-9);
    leader.setAttribute('d','M'+tx+' '+ty+'H'+anchor+'L'+x+' '+y);
    dot.setAttribute('cx',x);
    dot.setAttribute('cy',y);
  }
  const touch = matchMedia('(hover: none)');
  let pointer, pinned, point, pulses=thermalPulses(0), view=initialView;

  function inspect() {
    point = pinned || (pointer && pickPoint(pointer.x,pointer.y,pulses,view));
    note.hidden = !point;
    overlay.toggleAttribute('hidden',!point);
    field.classList.toggle('inspecting',!!point);
    field.classList.toggle('pinned',!!pinned);
    if (!point) return;
    const message = pinned ? (touch.matches ? 'Tap to release' : 'Click to release') : 'Click to pin';
    if (hint.textContent !== message) hint.textContent=message;
    const {u,v} = point;
    const t = sample(u,v,pulses);
    const [x,y] = view.project(u,v,177*t);
    const [bx,by] = view.project(u,v);
    note.hidden=x<0 || x>650 || y<0 || y>470;
    base.setAttribute('ry',Math.max(2,9*Math.sin(view.pitch)));
    guide.setAttribute('d', 'M'+x+' '+y+'V'+by);
    tip.setAttribute('transform','translate('+x+' '+y+')');
    base.setAttribute('cx',bx);
    base.setAttribute('cy',by);
    field.style.setProperty('--thermal-color',color(t));
    note.style.setProperty('--x',x/650*100+'%');
    note.style.setProperty('--y',y/470*100+'%');
    note.classList.toggle('below',y<185);
    note.classList.toggle('left',x>360);
    reading.textContent = t.toFixed(3);
    coordinates.textContent = 'x '+u.toFixed(2)+'  ·  y '+v.toFixed(2);
  }
  function position(event) {
    const r = surface.getBoundingClientRect();
    return {x:(event.clientX-r.left)*650/r.width, y:(event.clientY-r.top)*470/r.height};
  }
  function clear() {
    pointer=pinned=null;
    surface.setAttribute('aria-label','Heat diffusion probe');
    inspect();
  }
  let drag=null, skipClick=false, beforeClick=null;
  const rotationRate=2*Math.PI/((Number(field.dataset.rotationPeriod)||90)*1000);
  let resumeAt=-Infinity;
  function holdRotation() {
    resumeAt=performance.now()+3000;
  }
  function advanceRotation(last,now) {
    if (drag || now<=resumeAt) return;
    // Ease back in from the exact view the visitor left, with no catch-up.
    const t=clamp((now-resumeAt)/700,0,1);
    const delta=(now-Math.max(last,resumeAt))*rotationRate*t*t*(3-2*t);
    view=makeView((view.yaw+delta)%(2*Math.PI),view.pitch,view.zoom);
  }
  function changeView(next) {
    holdRotation();
    view=next;
    requestDraw();
  }
  function zoom(factor) {
    changeView(makeView(view.yaw,view.pitch,view.zoom*factor));
  }
  surface.addEventListener('wheel',event=>{
    if (event.ctrlKey || event.metaKey || !event.deltaY) return;
    const unit=event.deltaMode===1 ? 16 : event.deltaMode===2 ? 470 : 1;
    const delta=clamp(event.deltaY*unit,-240,240);
    if ((view.zoom>=2 && delta<0) || (view.zoom<=.65 && delta>0)) return;
    event.preventDefault();
    if (!pinned) pointer=position(event);
    zoom(Math.exp(-delta*.0016));
  },{passive:false});

  surface.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button!==0) return;
    skipClick=false;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,view};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove',event=>{
    if (!event.isPrimary) return;
    if (drag && drag.id===event.pointerId) {
      const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
      if (!skipClick && Math.hypot(dx,dy)<5) return;
      skipClick=true;
      pointer=null;
      field.classList.add('rotating');
      const start=drag.view;
      changeView(makeView(start.yaw-dx*5/surface.clientWidth,
        start.pitch+dy*1.9/surface.clientHeight,view.zoom));
      return;
    }
    if (event.pointerType==='touch' || pinned) return;
    pointer=position(event);
    inspect();
  });
  function endDrag(event) {
    if (!drag || event.pointerId!==drag.id) return;
    if (skipClick) holdRotation();
    drag=null;
    field.classList.remove('rotating');
    inspect();
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(type,endDrag);
  surface.addEventListener('pointerleave',()=>{pointer=null; inspect();});
  surface.addEventListener('click',event=>{
    if (skipClick) return;
    // Native double-click sends two clicks first. Undo the first click's
    // probe change on the second so a view reset preserves a pinned sample.
    if (event.detail===2) {
      pinned=beforeClick;
    } else {
      beforeClick=pinned;
      const {x,y}=position(event);
      pinned=pinned ? null : pickPoint(x,y,pulses,view);
    }
    pointer=null;
    inspect();
  });
  surface.addEventListener('dblclick',event=>{
    event.preventDefault();
    if (!skipClick) changeView(initialView);
  });
  surface.tabIndex=0;
  surface.setAttribute('role','group');
  surface.setAttribute('aria-label','Heat diffusion probe');
  surface.setAttribute('aria-describedby','probe-help');
  field.addEventListener('keydown',event=>{
    if (event.key==='Escape' && point) clear();
  });
  surface.addEventListener('keydown',event=>{
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (['+','=','-','Home','0','w','a','s','d'].includes(event.key)) {
      event.preventDefault();
      if (event.key==='0' || event.key==='Home') changeView(initialView);
      else if ('+-='.includes(event.key)) zoom(event.key==='-'?1/1.15:1.15);
      else {
        const yaw=view.yaw+({a:.16,d:-.16}[event.key]||0);
        const pitch=view.pitch+({s:.12,w:-.12}[event.key]||0);
        changeView(makeView(yaw,pitch,view.zoom));
      }
      return;
    }
    const step=event.shiftKey ? .1 : .02;
    const moves={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    if (!Object.hasOwn(moves,event.key)) return;
    event.preventDefault();
    const [du,dv]=moves[event.key];
    const {u,v}=point || {u:.5,v:.5};
    const bound=n=>Math.max(0,Math.min(1,n));
    pinned={u:bound(u+du),v:bound(v+dv)};
    inspect();
    surface.setAttribute('aria-label','Heat diffusion probe. '+coordinates.textContent+', relative temperature '+reading.textContent);
  });
  inspect();
  return {
    get view() {return view;},
    advanceRotation,
    update(next,phase) {
      pulses=next;
      explain(phase);
      if (pointer || pinned || point) inspect();
    }
  };
}

// Pausing or scrolling off screen stops both the heat input and the camera.
(() => {
  const field=document.querySelector('.field');
  let canvas=field.querySelector('canvas');
  const poster=field.querySelector('img');
  const toggle=field.querySelector('.toggle');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const speed=Number(field.dataset.speed)||1;
  const autoRotate=field.dataset.autoRotate==='true';
  let viewFrame=0,frame=0,last=null,phase=0;
  let running=false,visible=false;
  // Switch to a fresh canvas for 2D if the browser cannot run the shaders.
  function fallback() {
    const replacement=canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas=replacement;
    return canvasSurface(canvas);
  }
  let draw=typeof createHeatSurface==='function' && createHeatSurface(canvas);
  let frameInterval=1000/(draw?60:30);
  if (!draw) draw=fallback();
  if (!draw) return;
  canvas.addEventListener('webglcontextlost',()=>{
    frameInterval=1000/30;
    draw=fallback();
    if(!draw){play(false);canvas.hidden=toggle.hidden=true;poster.style.opacity='1';}
    else render();
  });
  const interaction=setupInteraction(field,()=>{
    if (!viewFrame) viewFrame=requestAnimationFrame(render);
  });
  function render(){
    cancelAnimationFrame(viewFrame);viewFrame=0;
    if(!draw)return;
    const pulses=thermalPulses(phase);
    draw(pulses,interaction.view);
    interaction.update(pulses,phase);
  }
  function tick(now){
    if(last===null)last=now;
    if(now-last>=frameInterval-1){
      if(autoRotate&&!motion.matches)interaction.advanceRotation(last,now);
      phase=(phase+(now-last)*speed/18000)%1;
      last=now;
      render();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    last=null;
    if(running&&visible&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  function play(value){
    running=value;
    toggle.classList.toggle('playing',running);
    toggle.title=(running?'Pause':'Play')+' heat diffusion';
    toggle.setAttribute('aria-label',toggle.title);
    sync();
  }
  toggle.addEventListener('click',()=>play(!running));
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{if(motion.matches)play(false);});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  }).observe(field);
  render();
  canvas.hidden=toggle.hidden=false;
  poster.style.opacity='0';
  play(field.dataset.autoplay==='true'&&!motion.matches);
})();
