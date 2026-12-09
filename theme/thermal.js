(() => {
  const demo = document.querySelector(".thermal-demo");
  if (!demo) return;
  const canvas = demo.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const field = document.createElement("canvas");
  const fieldContext = field.getContext("2d");
  if (!ctx || !fieldContext) return;

  const motion = demo.querySelector("#thermal-motion");
  const description = demo.querySelector("#thermal-description");
  const modes = [...demo.querySelectorAll("[data-flow]")];
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const period = 12;
  let elapsed = 3;
  let flowing = true;
  let playing = !preference.matches;
  let visible = false;
  let frame = 0;
  let previous = 0;
  let width, height, pixels;

  // Fixed temperature scale across both modes and every frame.
  const stops = [
    [0, 16, 42, 52], [.035, 26, 62, 75], [.11, 36, 83, 105],
    [.24, 61, 133, 138], [.4, 119, 179, 157], [.57, 218, 181, 105],
    [.75, 249, 175, 92], [1, 255, 221, 164]
  ];
  const palette = Array.from({length: 256}, (_, i) => {
    const v = i / 255;
    const end = stops.findIndex((s, j) => j > 0 && s[0] >= v);
    const a = stops[end - 1], b = stops[end];
    return a.slice(1).map((n, j) => Math.round(n + (b[j + 1] - n) * (v - a[0]) / (b[0] - a[0])));
  });

  function draw() {
    if (!width || !height) return;
    const t = elapsed / period;
    const x0 = width * .19, y0 = height * .46;
    const x = x0 + (flowing ? t * width * .62 : 0);
    // Two-dimensional Gaussian pulse at constant velocity and diffusivity:
    // variance grows linearly in time and peak temperature decays inversely.
    const initial = Math.pow(height * .17, 2);
    const variance = initial * (1 + 2.3 * t);
    const peak = initial / variance;
    const w = field.width, h = field.height;
    const columns = Array.from({length: w}, (_, col) =>
      Math.exp(-Math.pow((col + .5) * width / w - x, 2) / (2 * variance)));
    for (let row = 0; row < h; row++) {
      const yFactor = peak * Math.exp(-Math.pow((row + .5) * height / h - y0, 2) / (2 * variance));
      for (let col = 0; col < w; col++) {
        const rgb = palette[Math.round(255 * columns[col] * yFactor)];
        const offset = 4 * (row * w + col);
        pixels.data[offset] = rgb[0]; pixels.data[offset + 1] = rgb[1];
        pixels.data[offset + 2] = rgb[2]; pixels.data[offset + 3] = 255;
      }
    }
    fieldContext.putImageData(pixels, 0, 0);
    ctx.drawImage(field, 0, 0, width, height);
    // Each contour has a fixed temperature, including when the pulse weakens.
    ctx.lineWidth = .85;
    ctx.strokeStyle = "rgba(233,247,224,.44)";
    for (const level of [.04, .09, .18, .32, .53, .75]) {
      if (level >= peak) continue;
      ctx.beginPath();
      ctx.arc(x, y0, Math.sqrt(-2 * variance * Math.log(level / peak)), 0, 2 * Math.PI);
      ctx.stroke();
    }
    if (flowing) {
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = "rgba(214,239,235,.36)";
      const spacing = 68;
      for (let row = 0; row < 5; row++) {
        const y = height * (.13 + row * .153);
        const offset = (row * 29 + t * width * .62) % spacing;
        ctx.beginPath();
        for (let px = offset - spacing; px < width; px += spacing) {
          ctx.moveTo(px, y); ctx.lineTo(px + 12, y);
        }
        ctx.stroke();
      }
    }
  }
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = Math.round(bounds.width); height = Math.round(bounds.height);
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    field.width = Math.min(width, 360); field.height = Math.max(1, Math.round(field.width * height / width));
    pixels = fieldContext.createImageData(field.width, field.height);
    draw();
  }
  function tick(now) {
    if (!previous) previous = now;
    if (now - previous >= 50) {
      elapsed = (elapsed + Math.min(now - previous, 150) / 1000) % period;
      previous = now;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    previous = 0;
    motion.textContent = playing ? "Pause" : "Play";
    motion.setAttribute("aria-label", playing ? "Pause heat animation" : "Play heat animation");
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  for (const button of modes) button.addEventListener("click", () => {
    flowing = button.dataset.flow === "on";
    for (const option of modes) option.setAttribute("aria-pressed", String(option === button));
    description.textContent = flowing
      ? "Flow carries the heat pulse downstream as it spreads and cools."
      : "In still fluid, the heat pulse spreads and cools around its release point.";
    draw();
  });
  motion.addEventListener("click", () => { playing = !playing; schedule(); });
  preference.addEventListener("change", () => { playing = !preference.matches; schedule(); });
  document.addEventListener("visibilitychange", schedule);
  demo.hidden = false;
  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; schedule(); }).observe(demo);
  schedule();
})();
