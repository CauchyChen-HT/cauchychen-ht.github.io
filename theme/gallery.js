(() => {
  if (!window.HTMLDialogElement?.prototype.showModal) return;
  const images = [...document.querySelectorAll("figure > a > img")].filter(img =>
    !img.parentElement.hidden && new URL(img.src).origin === location.origin);
  if (!images.length) return;

  const icon = path => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${path}"/></svg>`;
  const button = (label, path) => `<button type="button" aria-label="${label}" title="${label}">${icon(path)}</button>`;
  const viewer = document.createElement("dialog");
  viewer.className = "gallery";
  viewer.setAttribute("aria-label", "Figure viewer");
  viewer.innerHTML = `
    <div class="gallery-bar">
      <strong aria-live="polite"></strong>
      <a target="_blank" rel="noopener noreferrer">Open original ${icon("M5 19 19 5M6 5h13v13")}</a>
      ${button("Close", "M6 6l12 12M6 18 18 6")}
    </div>
    <div class="gallery-stage" tabindex="0" role="region" aria-label="Enlarged figure"><img alt=""></div>
    <p aria-live="polite"></p>
    <div class="gallery-bar">
      ${button("Previous figure", "M15 5l-7 7 7 7")}
      ${button("Zoom out", "M5 12h14")}
      <button type="button" class="gallery-fit" title="Fit to window" aria-live="polite"></button>
      ${button("Zoom in", "M5 12h14M12 5v14")}
      ${button("Next figure", "M9 5l7 7-7 7")}
    </div>`;
  document.body.append(viewer);
  const [close, prev, minus, fit, plus, next] = viewer.querySelectorAll("button");
  const stage = viewer.querySelector(".gallery-stage");
  const photo = stage.querySelector("img");
  let current, opener, zoom;
  close.autofocus = true;
  prev.hidden = next.hidden = images.length === 1;

  // Use native scrolling for touch and keyboard panning. Keep the same point in view.
  function resize(scale = zoom) {
    const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
    const y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    zoom = Math.max(1, Math.min(4, scale));
    fit.textContent = zoom * 100 + "%";
    fit.setAttribute("aria-label", fit.textContent + " zoom. Fit to window");
    minus.disabled = zoom === 1;
    plus.disabled = zoom === 4;
    if (!photo.naturalWidth) return;
    const ratio = Math.min(stage.offsetWidth / photo.naturalWidth, stage.offsetHeight / photo.naturalHeight);
    photo.style.width = photo.naturalWidth * ratio * zoom + "px";
    stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
    stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
  }

  function show(index) {
    current = (index + images.length) % images.length;
    const img = images[current];
    viewer.querySelector("strong").textContent = `Figure ${current + 1} of ${images.length}`;
    viewer.querySelector("a").href = img.parentElement.href;
    viewer.querySelector("p").textContent = img.alt;
    photo.alt = img.alt;
    photo.src = img.src;
    resize(1);
  }
  photo.onload = () => resize();
  new ResizeObserver(() => { if (viewer.open) resize(); }).observe(stage);
  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  minus.onclick = () => resize(zoom - .5);
  plus.onclick = () => resize(zoom + .5);
  fit.onclick = () => resize(1);
  close.onclick = () => viewer.close();
  viewer.onclick = event => {
    if (event.target === viewer) viewer.close();
  };
  viewer.onclose = () => opener.focus({preventScroll: true});
  viewer.onkeydown = event => {
    if (images.length === 1 || event.altKey || event.metaKey || event.ctrlKey || (zoom > 1 && event.target === stage)) return;
    if (event.key === "ArrowLeft") prev.click();
    if (event.key === "ArrowRight") next.click();
  };
  images.forEach((img, i) => {
    const link = img.parentElement;
    link.setAttribute("aria-haspopup", "dialog");
    link.setAttribute("aria-label", "Enlarge figure. " + img.alt);
    link.addEventListener("click", event => {
      if (event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      viewer.showModal();
      show(i);
    });
  });
})();
