// Sum of three Gaussian temperature pulses in a uniform, unbounded 2D medium.
// Use the same function for the surface, projected contours and probe.
function temperature(u, v, time) {
  const heat = (x, y, w, h) => {
    const sx = w*w + time, sy = h*h + time;
    return w*h / Math.sqrt(sx*sy) * Math.exp(-((u-x)**2 / sx + (v-y)**2 / sy));
  };
  return heat(.455,.35,.14,.21) + .71*heat(.76,.61,.158,.135) + .48*heat(.205,.626,.13,.16);
}
const project = (u,v,z=0) => [286 + 334*u - 257*v, 200 + 105*u + 141*v - z];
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

function drawField(ctx, time, pulse=0) {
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
  ctx.fillText('x',180,423);
  ctx.fillText('y',506,402);
  // Grid beneath the surface and its orthogonal projection.
  ctx.save();
  ctx.translate(325,324); ctx.scale(1, .4);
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
  line([[621,213],[621,67],[617,74]],'#698eb5',1);
  line([[621,67],[625,74]],'#698eb5',1);
  ctx.fillText('T',614,55);
  ctx.lineJoin='round';
  for(let j=1;j<=steps;j++){
    const back=rows[j-1], front=rows[j];
    for(let i=1;i<=steps;i++){
      const a=back[i-1], b=back[i], c=front[i], d=front[i-1];
      const avg=(a.t+b.t+c.t+d.t)*.25;
      const tone=color(avg, 1-(a.t-d.t+b.t-c.t-2*(a.t-b.t+d.t-c.t))*.37);
      line([a.top,b.top,c.top,d.top,a.top], tone, .7);
      ctx.fillStyle=tone;
      ctx.fill();
      line([d.top,a.top,b.top],'rgba(235,253,255,.65)',.62);
    }
  }
}

// Intersect the viewing ray with the surface, starting on the near side.
// At a fixed screen x, u is linear in v. Scan from the largest visible v
// to avoid selecting a point hidden behind a peak, then refine the crossing.
function pickPoint(x, y, time, pulse) {
  const u = v => (x - 286 + 257*v) / 334;
  const min = Math.max(0,(286-x)/257), max = Math.min(1,(620-x)/257);
  if (min > max) return null;
  const height = v => 115 + 105*u(v) + 141*v - 177*sample(u(v),v,time,pulse);
  let near = max, previous = height(near);
  for (let i=1; i<=66; i++) {
    let far = max - (max-min)*i/66;
    const next = height(far);
    if (previous===y) return {u:u(near), v:near};
    if ((previous-y)*(next-y) <= 0) {
      for (let k=0; k<10; k++) {
        const mid = (near+far)/2;
        if ((height(mid)-y)*(previous-y) > 0) near=mid;
        else far=mid;
      }
      return {u:u(near), v:near};
    }
    near=far;
    previous=next;
  }
  return null;
}

function setupProbe(field) {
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
  let pointer, pinned, point, time=0, pulse=0;

  function inspect() {
    point = pinned || (pointer && pickPoint(pointer.x,pointer.y,time,pulse));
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
    const [x,y] = project(u,v,85+177*t);
    const [bx,by] = project(u,v);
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
  surface.addEventListener('pointermove',event=>{
    if (event.pointerType==='touch' || pinned) return;
    pointer=position(event);
    inspect();
  });
  surface.addEventListener('pointerleave',()=>{pointer=null; inspect();});
  surface.addEventListener('click',event=>{
    if (pinned) { clear(); return; }
    const {x,y} = position(event);
    pinned=pickPoint(x,y,time,pulse);
    pointer=null;
    inspect();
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
    update(t,p) {
      time=t; pulse=p;
      if (pointer || pinned) inspect();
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
  const probe = setupProbe(field);
  const diffusion = 7600, reheating = 1300, cycle = diffusion + reheating;
  const poster = field.querySelector('img');
  let running=false, visible=false, frame=0, last=null, elapsed=0;
  ctx.scale(canvas.width/650,canvas.height/470);

  function render() {
    // Spend more frames on the steep initial gradients. The slider always
    // indicates model time, including when the visitor scrubs manually.
    const fraction=Math.min(1,elapsed/diffusion)**2.4;
    const restart=Math.max(0,(elapsed-diffusion)/reheating);
    const pulse=restart*restart*(3-2*restart);
    const time=.14*fraction;
    range.value=Math.round(fraction*100);
    range.style.setProperty('--elapsed',range.value+'%');
    if (elapsed) drawField(ctx,time,pulse);
    canvas.hidden=!elapsed;
    poster.style.opacity=elapsed?'0':'1';
    probe.update(time,pulse);
  }
  function tick(now) {
    if (last===null) last=now;
    if (now-last >= 1000/24 - 1) {
      elapsed=(elapsed + now-last) % cycle;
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
    play(false); elapsed=0; probe.clear(); render();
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
