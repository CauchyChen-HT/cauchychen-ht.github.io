// Sum of Gaussian temperature pulses in an unbounded, uniform 2D medium.
// The height, colour and projected contours all represent the same field.
function drawField(ctx, time) {
  const steps = 66;
  const heat = (u, v, x, y, w, h) => {
    const sx = w*w + time, sy = h*h + time;
    return w*h / Math.sqrt(sx*sy) * Math.exp(-((u-x)**2 / sx + (v-y)**2 / sy));
  };
  const T = (u, v) => heat(u,v,.455,.35,.14,.21)
    + .71*heat(u,v,.76,.61,.158,.135) + .48*heat(u,v,.205,.626,.13,.16);
  const project = (u,v,z=0) => [286 + 334*u - 257*v, 200 + 105*u + 141*v - z];
  const spectrum = [[19,75,165],[4,120,224],[26,171,240],[66,221,215],[131,233,198],[254,232,117],[255,186,61],[255,125,44],[255,77,34],[221,37,42]];
  function color(t, shade=1) {
    const p = Math.max(0, Math.min(.999,t)) * (spectrum.length-1);
    const i = Math.floor(p);
    return 'rgb(' + spectrum[i].map((x,j)=>Math.min(255,Math.round(shade*(x+(spectrum[i+1][j]-x)*(p-i))))).join(',') + ')';
  }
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
    const u=i/steps, v=j/steps, t=T(u,v);
    return {base:project(u,v), top:project(u,v,85+t*177), t};
  }));
  ctx.save();
  // Linearly interpolate level crossings along each grid cell.
  for(let n=1;n<=14;n++){
    const level=(n/15)**1.48;
    ctx.beginPath();
    for(let j=1;j<=steps;j++)for(let i=1;i<=steps;i++){
      const corners=[rows[j-1][i-1],rows[j-1][i],rows[j][i],rows[j][i-1]];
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
// Use a static first frame until a visitor chooses to run the model.
(() => {
  const field = document.querySelector('.field');
  const canvas = field.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const controls = field.querySelector('.playback');
  const toggle = field.querySelector('.toggle');
  const range = field.querySelector('input');
  const reset = field.querySelector('.rewind');
  const duration = 6000;
  let start, frame, last;
  ctx.scale(canvas.width/650, canvas.height/470);
  function show(percent) {
    range.value = percent;
    range.style.setProperty('--elapsed', percent + '%');
    if (percent) drawField(ctx, .0014 * percent);
    canvas.hidden = !percent;
    field.querySelector('img').style.visibility = percent ? 'hidden' : '';
  }
  function setPlaying(playing) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    toggle.classList.toggle('playing',playing);
    toggle.title = (playing ? 'Pause' : 'Play') + ' heat diffusion';
    toggle.setAttribute('aria-label',toggle.title);
    if (playing) {
      if (range.valueAsNumber === 100) show(0);
      start = performance.now() - duration * range.valueAsNumber / 100;
      last = range.valueAsNumber;
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    const percent = Math.min(100, Math.max(0, Math.round(100 * (now-start) / duration)));
    if (percent !== last) show(percent);
    last = percent;
    if (percent < 100) frame = requestAnimationFrame(tick);
    else setPlaying(false);
  }
  toggle.addEventListener('click', () => setPlaying(!frame));
  reset.addEventListener('click', () => {setPlaying(false); show(0);});
  range.addEventListener('input', () => {setPlaying(false); show(range.valueAsNumber);});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPlaying(false);
  });
  range.value = 0;
  controls.hidden = false;
})();
