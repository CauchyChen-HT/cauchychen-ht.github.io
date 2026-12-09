const settings = document.currentScript.dataset;
if (location.protocol === "https:" && navigator.doNotTrack !== "1") {
  const queue = window._paq = window._paq || [];
  queue.push(["disableCookies"]);
  queue.push(["setTrackerUrl", settings.base + "matomo.php"]);
  queue.push(["setSiteId", settings.id]);
  queue.push(["trackPageView"]);
  const script = document.createElement("script");
  script.async = true;
  script.src = settings.base + "matomo.js";
  document.head.append(script);
}
