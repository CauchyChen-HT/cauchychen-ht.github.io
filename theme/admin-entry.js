"use strict";
(() => {
  const enter = document.getElementById("admin-entry");
  const wake = document.getElementById("admin-wake");
  const status = document.getElementById("admin-status");
  if (!enter || !wake || !status) return;
  const directUrl = enter.href, wakeUrl = wake.href;
  let checking = false, pending = false, waitingUntil = 0, timer;

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(check, delay);
  }
  function configure(state) {
    const recovery = state === "unavailable" || state === "notfound";
    enter.href = recovery ? wakeUrl : directUrl;
    enter.target = state === "ready" ? "_self" : "_blank";
    enter.textContent = recovery ? "恢复管理台连接 ↗" : "进入私有管理台 →";
    wake.href = recovery ? directUrl : wakeUrl;
    wake.target = "_blank";
    wake.textContent = recovery ? "工作区已启动？直接登录管理台 ↗" : "遇到 404 或工作区休眠？恢复连接 ↗";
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
        if (result?.service === "ke-chen-admin" && result.ready === true) state = "ready";
      } else if (response.status === 404) {
        state = "notfound";
      } else if (response.status === 502 || response.status === 503) {
        state = "unavailable";
      } else if (response.status === 401 || response.status === 403) {
        state = "auth";
      }
    } catch {
      // Browser cross-site cookie, CORS and network failures are inconclusive.
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
    const repeat = pending;
    pending = false;
    configure(state);
    if (state === "ready") {
      status.textContent = "管理服务已就绪，直接进入即可，无需唤醒。";
      if (waitingUntil > Date.now()) {
        waitingUntil = 0;
        clearTimeout(timer);
        location.assign(directUrl);
        return;
      }
      waitingUntil = 0;
    } else if (waitingUntil > Date.now()) {
      status.textContent = "请在新标签页连接原工作区；若显示 Restart codespace，请点一次。连接完成后，若未自动跳转，可在工作区的 Ports（端口）中打开 4181。";
      schedule(2500);
      return;
    } else {
      const expired = waitingUntil !== 0;
      waitingUntil = 0;
      status.textContent = expired
        ? "未能自动确认端口就绪。请在 GitHub 工作区的 Ports（端口）中打开 4181；若端口缺失，可手动转发 4181。"
        : state === "notfound"
          ? "管理端口返回 404。可能是工作区休眠、端口未转发或 GitHub 认证失效。请通过恢复入口检查原工作区。"
          : state === "unavailable"
            ? "管理服务暂不可用，请通过恢复入口连接原工作区。"
            : state === "auth"
              ? "请先确认已使用工作区所有者账号登录 GitHub。401/403 不表示工作区休眠。"
              : "浏览器无法确认私有端口状态。直接登录将在新标签打开；若出现 404，请返回本页点「恢复连接」。";
    }
    if (repeat) schedule(0);
  }

  function onLink(event) {
    const href = event.currentTarget.href;
    if (href === wakeUrl) {
      waitingUntil = Date.now() + 120000;
      status.textContent = "正在等待原工作区连接…";
      schedule(1000);
    } else {
      waitingUntil = 0;
      clearTimeout(timer);
    }
  }
  enter.addEventListener("click", onLink);
  wake.addEventListener("click", onLink);
  window.addEventListener("pageshow", () => schedule(0));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule(0);
  });
  check();
})();
