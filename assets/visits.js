(() => {
  const endpoint = document.currentScript.dataset.endpoint;
  if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl || !endpoint) return;
  fetch(endpoint, {method: "POST", body: location.pathname, credentials: "omit", referrerPolicy: "no-referrer", keepalive: true}).catch(() => {});
})();
