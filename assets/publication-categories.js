(() => {
  function restorePatentLink() {
    if (location.hash === "#patents") location.replace("publications.html#patents");
  }
  if (location.pathname.endsWith("/experience.html")) {
    restorePatentLink();
    window.addEventListener("hashchange", restorePatentLink);
    return;
  }
  const menu = document.querySelector(".publication-categories");
  if (!menu) return;
  const panels = document.querySelectorAll(".publication-type");
  function showCategory() {
    const id = location.hash === "#patents" ? "patents" : "articles";
    for (const panel of panels) panel.hidden = panel.id !== id;
    for (const link of menu.querySelectorAll("a")) {
      if (link.hash === "#" + id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }
  showCategory();
  window.addEventListener("hashchange", () => {
    showCategory();
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  });
})();
