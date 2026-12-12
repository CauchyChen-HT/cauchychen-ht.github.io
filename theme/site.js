const filter = document.querySelector(".filter");
if (filter) {
  const query = filter.querySelector("input");
  const status = filter.querySelector('[role="status"]');
  const years = [...document.querySelectorAll(".year-group")];
  const update = () => {
    const words = query.value.toLocaleLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const section of years) {
      let visible = 0;
      for (const article of section.querySelectorAll(".record")) {
        const content = article.textContent.toLocaleLowerCase();
        article.hidden = !words.every(word => content.includes(word));
        if (!article.hidden) visible++;
      }
      section.hidden = visible === 0;
      const jump = document.querySelector('.contents a[href="#' + section.id + '"]');
      if (jump) jump.hidden = section.hidden;
      count += visible;
    }
    status.textContent = !count ? "No matching articles. Try another search." : query.value.trim() ? count + (count === 1 ? " publication" : " publications") : "";
  };
  filter.hidden = false;
  query.addEventListener("input", update);
}
for (const image of document.querySelectorAll("figure a img")) {
  const fallback = () => { image.closest("a").hidden = true; };
  image.addEventListener("error", fallback);
  if (image.complete && !image.naturalWidth) fallback();
}

const copy = document.querySelector(".copy-cite");
if (copy) {
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    const text = copy.dataset.citation;
    try {
      await navigator.clipboard.writeText(text);
      const label = copy.querySelector("span");
      label.textContent = "Copied";
      setTimeout(() => { label.textContent = "Copy citation"; }, 2000);
    } catch {
      window.prompt("Select and copy the citation",text);
    }
  });
}
const cvLinks = document.querySelectorAll(".cv-nav a");
if (cvLinks.length) {
  function markSection() {
    const current = [...cvLinks].find(a => a.hash === location.hash) || cvLinks[0];
    for (const a of cvLinks) {
      if (a === current) a.setAttribute("aria-current","location");
      else a.removeAttribute("aria-current");
    }
  }
  markSection();
  window.addEventListener("hashchange",markSection);
}
