"use strict";
(() => {
  const enter = document.getElementById("admin-entry");
  if (!enter) return;
  const status = document.getElementById("admin-status");
  const direct = document.getElementById("admin-direct");
  const wake = enter.href;
  let ready = false, checking = false, waitingUntil = 0, timer;

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(check, delay);
  }

  async function check() {
    if (checking) return;
    checking = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(enter.dataset.health, {
        credentials: "include", cache: "no-store", referrerPolicy: "no-referrer", signal: controller.signal
      });
      const result = response.ok && await response.json();
      ready = result.service === "ke-chen-admin" && result.ready === true;
    } catch {
      ready = false;
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
    enter.href = ready ? direct.href : wake;
    enter.target = ready ? "_self" : "_blank";
    enter.textContent = ready ? "登录管理台 →" : "启动或唤醒工作区 ↗";
    if (ready) {
      status.textContent = "管理服务已就绪，可以登录。";
      if (waitingUntil > Date.now()) location.assign(direct.href);
      waitingUntil = 0;
    } else if (waitingUntil > Date.now()) {
      status.textContent = "正在连接。若 GitHub 显示 Restart codespace，请点一次。工作区连接完成后，可直接点下方「进入私有管理台」。";
      schedule(2500);
    } else {
      status.textContent = waitingUntil ? "浏览器未能自动确认私有端口状态。工作区连接完成后，点「进入私有管理台」继续。" : "首次或休眠后，先启动工作区。已连接时，直接点下方「进入私有管理台」。";
      waitingUntil = 0;
    }
  }

  enter.addEventListener("click", () => {
    if (!ready) {
      waitingUntil = Date.now() + 120000;
      schedule(1000);
    }
  });
  window.addEventListener("pageshow", () => schedule(0));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule(0);
  });
  check();
})();
