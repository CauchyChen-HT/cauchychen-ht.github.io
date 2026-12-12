// Sum of three Gaussian temperature pulses in a uniform, unbounded 2D medium.
// Use the same function for the surface, projected contours and probe.
function temperature(u, v, time) {
  const heat = (x, y, w, h) => {
    const sx = w*w + time, sy = h*h + time;
    return w*h / Math.sqrt(sx*sy) * Math.exp(-((u-x)**2 / sx + (v-y)**2 / sy));
  };
  return heat(.455,.35,.14,.21) + .71*heat(.76,.61,.158,.135) + .48*heat(.205,.626,.13,.16);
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
  const scale=zoom*Math.min(1,213/(diameter*tilt/2+88*vertical));
  const xu=dx*scale, xv=dy*scale, yu=du*scale, yv=dv*scale, zScale=vertical*scale;
  function project(u,v,z=0) {
    return [324.5+xu*(u-.5)+xv*(v-.5),235+yu*(u-.5)+yv*(v-.5)-zScale*(z-88)];
  }
  return {yaw,pitch,zoom,scale,xu,xv,yu,yv,zScale,project};
}
const initialView=makeView();

const spectrum = [[19,75,165],[4,120,224],[26,171,240],[66,221,215],[131,233,198],[254,232,117],[255,186,61],[255,125,44],[255,77,34],[221,37,42]];
function color(t, shade=1) {
  const p = Math.max(0, Math.min(.999,t)) * (spectrum.length-1);
  const i = Math.floor(p);
  return 'rgb(' + spectrum[i].map((x,j)=>Math.min(255,Math.round(shade*(x+(spectrum[i+1][j]-x)*(p-i))))).join(',') + ')';
}

// Refresh the hot spots between runs, without reversing the diffusion.
function sample(u, v, time, pulse) {
  const t = temperature(u,v,time);
  return pulse ? t + pulse * (temperature(u,v,0)-t) : t;
}

function drawField(ctx, time, pulse=0, view=initialView) {
  const {project,xu,xv,yu,yv}=view;
  const steps = 66;
  function line(points,stroke,width) {
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.strokeStyle=stroke;
    ctx.lineWidth=width;
    ctx.stroke();
  }
  ctx.clearRect(0,0,650,470);
  ctx.font='italic 19px Georgia,serif';ctx.fillStyle='#395d8a';
  ctx.textAlign='center';ctx.textBaseline='middle';
  // Fade each axis as it passes edge-on before labeling the opposite edge.
  const axisOpacity = width => Math.min(1,Math.abs(width)/(32*view.scale));
  function label(text,u,v,dx,dy) {
    const [x,y]=project(u,v);
    const size=Math.hypot(dx,dy);
    ctx.globalAlpha=axisOpacity(dy);
    ctx.fillText(text,x+dx*22/size,y+dy*22/size);
    ctx.globalAlpha=1;
  }
  const signU=xu<0?-1:1, signV=xv<0?-1:1;
  label('x',.5,xu>0?1:0,-yu*signU,xu*signU);
  label('y',xv<0?1:0,.5,-yv*signV,xv*signV);
  // Grid beneath the surface and its orthogonal projection.
  ctx.save();
  ctx.translate(...project(.5,.5));
  ctx.scale(view.scale,view.scale*Math.sin(view.pitch));
  const shadow = ctx.createRadialGradient(0,0,12,0,0,295);
  shadow.addColorStop(0,"#3768bf40"); shadow.addColorStop(1,"#528add00");
  ctx.fillStyle=shadow;ctx.fillRect(-295,-295,590,590);ctx.restore();
  for(let i=0; i<=12; i++) {
    const t=i/12;
    line([project(t,0),project(t,1)],'#5880ac4a',.8);
    line([project(0,t),project(1,t)],'#5880ac4a',.8);
  }
  const rows = Array.from({length:steps+1},(_,j)=>Array.from({length:steps+1},(_,i)=>{
    const u=i/steps, v=j/steps, t=sample(u,v,time,pulse);
    return {base:project(u,v), top:project(u,v,85+t*177), t};
  }));
  ctx.save();
  // Linearly interpolate level crossings along each grid cell.
  for(let n=1;n<=14;n++){
    const level=(n/15)**1.48;
    ctx.beginPath();
    for(let j=1;j<=steps;j++)for(let i=1;i<=steps;i++){
      const a0=rows[j-1][i-1], a1=rows[j-1][i], a2=rows[j][i], a3=rows[j][i-1];
      if (level<Math.min(a0.t,a1.t,a2.t,a3.t) || level>=Math.max(a0.t,a1.t,a2.t,a3.t)) continue;
      const corners=[a0,a1,a2,a3];
      let first=true;
      for (let k=0;k<4;k++){
        const a=corners[k], b=corners[(k+1)%4];
        if((a.t>level)===(b.t>level))continue;
        const f=(level-a.t)/(b.t-a.t);
        const x=a.base[0]+f*(b.base[0]-a.base[0]),y=a.base[1]+f*(b.base[1]-a.base[1]);
        if(first)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        first=!first;
      }
    }
    ctx.strokeStyle=color(level);
    ctx.lineWidth=1.2;ctx.stroke();
  }
  ctx.restore();
  ctx.setLineDash([3,4]);
  for(const row of [rows[0],rows[steps]])for(const p of [row[0],row[steps]])line([p.base,p.top],'#577ba6',.75);
  ctx.setLineDash([]);
  const [tx,ty]=project(xu>0?1:0,xv>0?1:0,85);
  const end=Math.max(34,ty-148*view.zScale);
  if (ty>end+20) {
    ctx.globalAlpha=axisOpacity(Math.min(Math.abs(xu),Math.abs(xv)));
    line([[tx,ty],[tx,end],[tx-4,end+7]],'#698eb5',1);
    line([[tx,end],[tx+4,end+7]],'#698eb5',1);
    ctx.fillText('T',tx,end-16);
    ctx.globalAlpha=1;
  }
  // Draw far cells before near cells. Along one screen ray the signs of
  // the changes in u and v are determined by the two horizontal coefficients.
  const reverseU=xv>0, reverseV=xu<0;
  ctx.lineJoin='round';
  for(let row=1;row<=steps;row++) {
    const j=reverseV ? steps+1-row : row;
    const back=rows[j-1], front=rows[j];
    for(let col=1;col<=steps;col++) {
      const i=reverseU ? steps+1-col : col;
      const a=back[i-1], b=back[i], c=front[i], d=front[i-1];
      const avg=(a.t+b.t+c.t+d.t)*.25;
      const tone=color(avg, 1-(a.t-d.t+b.t-c.t-2*(a.t-b.t+d.t-c.t))*.37);
      line([a.top,b.top,c.top,d.top,a.top], tone, .7);
      ctx.fillStyle=tone;
      ctx.fill();
      const far=reverseV ? (reverseU?c:d) : (reverseU?b:a);
      const side=reverseU===reverseV ? [d.top,far.top,b.top] : [a.top,far.top,c.top];
      line(side,'rgba(235,253,255,.65)',.62);
    }
  }
}

// Invert the screen projection at each height along the viewing ray.
// Clip the ray to the unit square, then find its first hit from above so
// a ridge in front obscures points behind it, including after a full turn.
function pickPoint(x, y, time, pulse, view) {
  const {xu,xv,yu,yv,zScale,project}=view;
  const [x0,y0]=project(0,0,85);
  const det=xu*yv-xv*yu;
  const u0=((x-x0)*yv-(y-y0)*xv)/det;
  const v0=((y-y0)*xu-(x-x0)*yu)/det;
  const du=-xv*zScale*177/det, dv=xu*zScale*177/det;
  let near=1.02, far=0;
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
  const residual = h => h-sample(u0+h*du,v0+h*dv,time,pulse);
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
  const touch = matchMedia('(hover: none)');
  let pointer, pinned, point, time=0, pulse=0, view=initialView;

  function inspect() {
    point = pinned || (pointer && pickPoint(pointer.x,pointer.y,time,pulse,view));
    note.hidden = !point;
    overlay.toggleAttribute('hidden',!point);
    field.classList.toggle('inspecting',!!point);
    field.classList.toggle('pinned',!!pinned);
    const message = pinned ? (touch.matches ? 'Tap to release' : 'Click to release')
      : point ? 'Click to pin' : touch.matches ? 'Tap to inspect' : 'Hover to inspect';
    if (hint.textContent !== message) hint.textContent=message;
    if (!point) return;
    const {u,v} = point;
    const t = sample(u,v,time,pulse);
    const [x,y] = view.project(u,v,85+177*t);
    const [bx,by] = view.project(u,v);
    note.hidden=x<0 || x>650 || y<0 || y>470;
    base.setAttribute('ry',Math.max(2,9*Math.sin(view.pitch)));
    guide.setAttribute('d', 'M'+x+' '+y+'V'+by);
    tip.setAttribute('transform','translate('+x+' '+y+')');
    base.setAttribute('cx',bx);
    base.setAttribute('cy',by);
    field.style.setProperty('--thermal-color',color(t));
    field.style.setProperty('--reading',Math.min(100,t*100)+'%');
    note.style.setProperty('--x',x/650*100+'%');
    note.style.setProperty('--y',y/470*100+'%');
    note.classList.toggle('below',y<145);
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
  const tools=field.querySelector('.view-tools');
  const minus=tools.querySelector('.zoom-out');
  const plus=tools.querySelector('.zoom-in');
  const resetView=tools.querySelector('.reset-view');
  function changeView(next) {
    holdRotation();
    view=next;
    field.classList.toggle('adjusted',view!==initialView);
    minus.disabled=view.zoom<=.65;
    plus.disabled=view.zoom>=2;
    resetView.querySelector('span').textContent=Math.round(view.zoom*100)+'%';
    requestDraw();
  }
  function zoom(factor) {
    changeView(makeView(view.yaw,view.pitch,view.zoom*factor));
  }
  minus.addEventListener('click',()=>zoom(1/1.15));
  plus.addEventListener('click',()=>zoom(1.15));
  resetView.addEventListener('click',()=>changeView(initialView));
  tools.hidden=false;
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
      pinned=pinned ? null : pickPoint(x,y,time,pulse,view);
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
  hint.hidden=false;
  inspect();
  return {
    get view() {return view;},
    advanceRotation,
    update(t,p) {
      time=t; pulse=p;
      if (pointer || pinned || point) inspect();
    },
    clear
  };
}

// Suspend drawing off screen without losing the visitor's playback choice.
(() => {
  const field = document.querySelector('.field');
  const canvas = field.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const controls = field.querySelector('.playback');
  const toggle = controls.querySelector('.toggle');
  const range = controls.querySelector('input');
  const reset = controls.querySelector('.rewind');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const speed = Number(field.dataset.speed) || 1;
  const autoRotate = field.dataset.autoRotate==='true';
  let viewFrame=0;
  const interaction=setupInteraction(field,()=>{
    if (!viewFrame) viewFrame=requestAnimationFrame(render);
  });
  const diffusion = 7600, reheating = 1300, cycle = diffusion + reheating;
  const poster = field.querySelector('img');
  let running=false, visible=false, frame=0, last=null, elapsed=0;
  ctx.scale(canvas.width/650,canvas.height/470);

  function render() {
    cancelAnimationFrame(viewFrame);
    viewFrame=0;
    // Spend more frames on the steep initial gradients. The slider always
    // indicates model time, including when the visitor scrubs manually.
    const fraction=Math.min(1,elapsed/diffusion)**2.4;
    const restart=Math.max(0,(elapsed-diffusion)/reheating);
    const pulse=restart*restart*(3-2*restart);
    const time=.14*fraction;
    range.value=Math.round(fraction*100);
    range.style.setProperty('--elapsed',range.value+'%');
    const usePoster=elapsed===0 && interaction.view===initialView;
    if (!usePoster) drawField(ctx,time,pulse,interaction.view);
    canvas.hidden=usePoster;
    poster.style.opacity=usePoster?'1':'0';
    interaction.update(time,pulse);
  }
  function tick(now) {
    if (last===null) last=now;
    if (now-last >= 1000/24 - 1) {
      // Camera speed uses real time, independent of the diffusion cycle.
      if (autoRotate && !motion.matches) interaction.advanceRotation(last,now);
      elapsed=(elapsed + (now-last)*speed) % cycle;
      last=now;
      render();
    }
    frame=requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last=null;
    if (running && visible && !document.hidden) frame=requestAnimationFrame(tick);
  }
  function play(value) {
    running=value;
    toggle.classList.toggle('playing',running);
    toggle.title=(running?'Pause':'Play')+' heat diffusion';
    toggle.setAttribute('aria-label',toggle.title);
    sync();
  }
  toggle.addEventListener('click',()=>play(!running));
  reset.addEventListener('click',()=>{
    play(false); elapsed=0; interaction.clear(); render();
  });
  range.addEventListener('input',()=>{
    play(false);
    elapsed=diffusion*(range.valueAsNumber/100)**(1/2.4);
    render();
  });
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{if (motion.matches) play(false);});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  }).observe(field);
  controls.hidden=false;
  range.value=0;
  play(field.dataset.autoplay==='true' && !motion.matches);
})();
