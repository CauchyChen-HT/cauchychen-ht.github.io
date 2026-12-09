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
    status.textContent = query.value.trim() ? count + (count === 1 ? " publication" : " publications") : "";
  };
  filter.hidden = false;
  query.addEventListener("input", update);
}
for (const image of document.querySelectorAll("figure img")) {
  const fallback = () => { image.closest("a").hidden = true; };
  image.addEventListener("error", fallback);
  if (image.complete && !image.naturalWidth) fallback();
}
