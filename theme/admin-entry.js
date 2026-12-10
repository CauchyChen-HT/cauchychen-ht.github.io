"use strict";
(() => {
  const enter = document.getElementById("admin-entry");
  const wake = document.getElementById("admin-wake");
  const status = document.getElementById("admin-status");
  if (!enter || !wake || !status) return;

  // The private port is always the primary navigation. A cross-origin
  // failure (including a blocked GitHub cookie) cannot prove suspension.
  let checking = false, pending = false, waitingUntil = 0, timer;

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(check, delay);
  }

  async function check() {
    if (checking) { pending = true; return; }
    checking = true;
    let state = "unknown";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(enter.dataset.health, {
        credentials: "include", cache: "no-store", redirect: "error",
        referrerPolicy: "no-referrer", signal: controller.signal
      });
      if (response.ok) {
        const result = await response.json();
        if (result?.service === "ke-chen-admin" && result.ready === true) {
          state = "ready";
        }
      } else if (response.status === 503 || response.status === 502) {
        state = "unavailable";
      }
    } catch {
      // A network, CORS, authentication or timeout error is inconclusive.
    } finally {
      clearTimeout(timeout);
      checking = false;
    }

    const repeat = pending;
    pending = false;
    if (state === "ready") {
      status.textContent = "管理服务已就绪，直接进入即可，无需唤醒。";
      if (waitingUntil > Date.now()) {
        waitingUntil = 0;
        clearTimeout(timer);
        location.assign(enter.href);
        return;
      }
      waitingUntil = 0;
    } else if (waitingUntil > Date.now()) {
      status.textContent = "正在等待工作区启动。若 GitHub 显示 Restart codespace，请点一次。连接完成后也可直接进入管理台。";
      schedule(2500);
      return;
    } else {
      const expired = waitingUntil !== 0;
      waitingUntil = 0;
      status.textContent = expired
        ? "未能自动确认启动结果。若工作区已连接，请直接进入管理台。"
        : state === "unavailable"
          ? "管理服务暂不可用。若工作区已休眠，请使用下方的启动入口。"
          : "可直接进入管理台；若提示 GitHub 登录，请先完成认证。仅在工作区已休眠或未启动时使用下方启动入口。";
    }
    if (repeat) schedule(0);
  }

  enter.addEventListener("click", () => {
    // Do not let an old wake attempt cause another navigation.
    waitingUntil = 0;
    clearTimeout(timer);
  });
  wake.addEventListener("click", () => {
    waitingUntil = Date.now() + 120000;
    status.textContent = "正在等待工作区启动…";
    schedule(1000);
  });
  window.addEventListener("pageshow", () => schedule(0));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule(0);
  });
  check();
})();
