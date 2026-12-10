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
        credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", signal: controller.signal
      });
      const result = response.ok && await response.json();
      ready = result.collector === "ke-chen-pageviews-v1" && result.adminReady === true;
    } catch {
      ready = false;
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
    enter.href = ready ? direct.href : wake;
    enter.target = ready ? "_self" : "_blank";
    enter.textContent = ready ? "登录管理台 →" : "唤醒并打开管理台 ↗";
    if (ready) {
      status.textContent = "管理服务已就绪，可以登录。";
      if (waitingUntil > Date.now()) location.assign(direct.href);
      waitingUntil = 0;
    } else if (waitingUntil > Date.now()) {
      status.textContent = "正在等待管理服务启动。工作区连接后回到此页，服务就绪时会自动进入登录。";
      schedule(2500);
    } else {
      status.textContent = waitingUntil ? "尚未收到服务响应。请确认工作区已连接，再点击唤醒按钮重试。" : "尚未确认管理服务就绪。点击上方按钮可打开原工作区。";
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
