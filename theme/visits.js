(() => {
  const endpoint = document.currentScript.dataset.endpoint;
  if (location.protocol === "file:" || ["localhost","127.0.0.1","[::1]"].includes(location.hostname)) return;
  if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl || !endpoint) return;
  fetch(endpoint, {method: "POST", body: location.pathname, credentials: "omit", referrerPolicy: "no-referrer", keepalive: true}).catch(() => {});
})();
