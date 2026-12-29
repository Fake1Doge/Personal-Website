import { SITE_CONFIG } from "./config.js";
import { initGitHubRepos } from "./github.js";
import { initOrbitalScene } from "./scene.js";

const STORAGE_UI_KEY = "fake1doge_ui_visible_v1";
const STORAGE_VISOR_KEY = "fake1doge_visor_enabled_v1";
const SETTLE_DELAY_MS = 380;
const SETTLE_EPSILON = 0.004;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function smootherstep(t) {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function easeInOutSineCubic(t) {
  const x = clamp01(t);
  const sine = 0.5 - 0.5 * Math.cos(Math.PI * x);
  const cubic =
    x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  return 0.5 * (sine + cubic);
}

function readStoredBool(key, defaultValue) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    if (raw === "0" || raw === "false") return false;
    if (raw === "1" || raw === "true") return true;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

function writeStoredBool(key, value) {
  try {
    window.localStorage.setItem(key, value ? "true" : "false");
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function safeCommHref(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback.
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function getMaxScroll() {
  return Math.max(
    1,
    document.documentElement.scrollHeight - window.innerHeight
  );
}

function interpolateTelemetry(progress, waypoints) {
  if (!waypoints.length) {
    return { code: "00", altKm: 408.2, velKms: 7.66 };
  }
  if (progress <= waypoints[0].target) {
    return {
      code: waypoints[0].code,
      altKm: waypoints[0].altKm,
      velKms: waypoints[0].velKms,
    };
  }
  const last = waypoints[waypoints.length - 1];
  if (progress >= last.target) {
    return {
      code: last.code,
      altKm: last.altKm,
      velKms: last.velKms,
    };
  }

  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (progress >= a.target && progress <= b.target) {
      const span = Math.max(1e-5, b.target - a.target);
      const t = clamp01((progress - a.target) / span);
      return {
        code: t < 0.5 ? a.code : b.code,
        altKm: lerp(a.altKm, b.altKm, t),
        velKms: lerp(a.velKms, b.velKms, t),
      };
    }
  }

  return {
    code: last.code,
    altKm: last.altKm,
    velKms: last.velKms,
  };
}

function computeSectionOpacity(progress, wp) {
  const { fadeInStart, holdStart, holdEnd, fadeOutEnd } = wp;
  if (
    typeof fadeInStart !== "number" ||
    typeof holdStart !== "number" ||
    typeof holdEnd !== "number" ||
    typeof fadeOutEnd !== "number"
  ) {
    return 0;
  }
  if (progress <= fadeInStart || progress >= fadeOutEnd) return 0;
  if (progress < holdStart) {
    return smootherstep((progress - fadeInStart) / Math.max(1e-4, holdStart - fadeInStart));
  }
  if (progress <= holdEnd) return 1;
  return 1 - smootherstep((progress - holdEnd) / Math.max(1e-4, fadeOutEnd - holdEnd));
}

function findNearestWaypoint(progress, waypoints) {
  if (!waypoints.length) return null;
  let best = waypoints[0];
  let bestDist = Math.abs(progress - best.target);
  for (let i = 1; i < waypoints.length; i += 1) {
    const dist = Math.abs(progress - waypoints[i].target);
    if (dist < bestDist) {
      best = waypoints[i];
      bestDist = dist;
    }
  }
  return best;
}

function bootstrap() {
  const rootStyle = document.documentElement.style;
  const body = document.body;
  const stageEl = document.getElementById("scene-stage");
  const canvasEl = document.getElementById("webgl-canvas");
  const bootScreenEl = document.getElementById("boot-screen");

  const telemetryCodeEl = document.getElementById("telemetry-code");
  const telemetryAltEl = document.getElementById("telemetry-alt");
  const telemetryVelEl = document.getElementById("telemetry-vel");

  const uiToggleBtn = document.getElementById("ui-toggle");
  const uiToggleLabel = document.getElementById("ui-toggle-label");
  const visorToggleBtn = document.getElementById("visor-toggle");
  const visorToggleLabel = document.getElementById("visor-toggle-label");

  const railListEl = document.getElementById("waypoint-rail-list");
  const mobileListEl = document.getElementById("mobile-waypoint-list");
  const scrollCueEl = document.getElementById("scroll-cue");
  const backToDockBtn = document.getElementById("back-to-dock-btn");

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener?.("change", (event) => {
    reducedMotion = event.matches;
  });

  const mobileLayoutQuery = window.matchMedia("(max-width: 900px)");
  let isMobileLayout = mobileLayoutQuery.matches;
  mobileLayoutQuery.addEventListener?.("change", (event) => {
    isMobileLayout = event.matches;
    for (const item of sectionStates) item.lastOpacity = -1;
    updateHudForProgress(smoothProgress);
  });

  const waypoints = [...(SITE_CONFIG.waypoints || [])].sort(
    (a, b) => a.target - b.target
  );
  const pureViewEnd = SITE_CONFIG.timeline?.pureViewEnd ?? 0.08;

  // Toast helper for copy confirmations.
  let toastEl = document.querySelector(".toast");
  let toastTimer = null;
  function showToast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove("is-visible");
    }, 1800);
  }

  // Hydrate identity and comms safely using textContent / DOM creation.
  function hydrateContent() {
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el && typeof text === "string") el.textContent = text;
    };

    setText("identity-name", SITE_CONFIG.displayName);
    setText("identity-role", SITE_CONFIG.role);
    setText("identity-status", SITE_CONFIG.statusText);
    setText("live-tz", SITE_CONFIG.timezoneLabel);
    setText("comms-lead", SITE_CONFIG.commsLead);
    setText("footer-copy", SITE_CONFIG.footerText);

    const bioEl = document.getElementById("identity-bio");
    if (bioEl) {
      bioEl.replaceChildren();
      for (const paragraph of SITE_CONFIG.aboutParagraphs || []) {
        const p = document.createElement("p");
        p.textContent = paragraph;
        bioEl.appendChild(p);
      }
    }

    const focusEl = document.getElementById("identity-focus");
    if (focusEl) {
      focusEl.replaceChildren();
      for (const item of SITE_CONFIG.focusItems || []) {
        const li = document.createElement("li");
        li.textContent = item;
        focusEl.appendChild(li);
      }
    }

    const profileLinkEl = document.getElementById("repos-profile-link");
    if (profileLinkEl && SITE_CONFIG.githubUsername) {
      profileLinkEl.href = `https://github.com/${encodeURIComponent(SITE_CONFIG.githubUsername)}`;
    }

    const commsLinksEl = document.getElementById("comms-links");
    if (commsLinksEl) {
      commsLinksEl.replaceChildren();
      for (const entry of SITE_CONFIG.comms || []) {
        const safeHref = safeCommHref(entry.href);
        const hasCopy = Boolean(entry.copyValue);

        const makeMainContent = () => {
          const labelSpan = document.createElement("span");
          labelSpan.className = "comms-label";
          labelSpan.textContent = entry.label || "";

          const valueSpan = document.createElement("span");
          valueSpan.className = "comms-value";
          valueSpan.textContent = entry.value || "";

          return [labelSpan, valueSpan];
        };

        if (safeHref && !hasCopy) {
          const link = document.createElement("a");
          link.className = "comms-link";
          link.href = safeHref;
          if (entry.external) {
            link.target = "_blank";
            link.rel = "noopener noreferrer";
          }

          const main = document.createElement("span");
          main.className = "comms-main";
          main.append(...makeMainContent());

          const arrowSpan = document.createElement("span");
          arrowSpan.className = "comms-arrow";
          arrowSpan.setAttribute("aria-hidden", "true");
          arrowSpan.textContent = entry.external ? "↗" : "→";

          link.append(main, arrowSpan);
          commsLinksEl.appendChild(link);
        } else if (safeHref && hasCopy) {
          const row = document.createElement("div");
          row.className = "comms-row";

          const link = document.createElement("a");
          link.className = "comms-main";
          link.href = safeHref;
          if (entry.external) {
            link.target = "_blank";
            link.rel = "noopener noreferrer";
          }
          link.append(...makeMainContent());

          const actions = document.createElement("div");
          actions.className = "comms-actions";

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "copy-btn";
          copyBtn.textContent = "COPY";
          copyBtn.setAttribute(
            "aria-label",
            `Copy ${entry.label || entry.value || "value"}`
          );
          copyBtn.addEventListener("click", async () => {
            const ok = await copyToClipboard(entry.copyValue);
            copyBtn.textContent = ok ? "COPIED" : "FAILED";
            copyBtn.classList.toggle("is-copied", ok);
            showToast(ok ? `Copied ${entry.copyValue}` : "Copy unavailable");
            window.setTimeout(() => {
              copyBtn.textContent = "COPY";
              copyBtn.classList.remove("is-copied");
            }, 1600);
          });

          const arrowSpan = document.createElement("span");
          arrowSpan.className = "comms-arrow";
          arrowSpan.setAttribute("aria-hidden", "true");
          arrowSpan.textContent = entry.external ? "↗" : "→";

          actions.append(copyBtn, arrowSpan);
          row.append(link, actions);
          commsLinksEl.appendChild(row);
        } else if (hasCopy) {
          const row = document.createElement("div");
          row.className = "comms-row";

          const main = document.createElement("div");
          main.className = "comms-main";
          main.append(...makeMainContent());

          const actions = document.createElement("div");
          actions.className = "comms-actions";

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "copy-btn";
          copyBtn.textContent = "COPY";
          copyBtn.setAttribute(
            "aria-label",
            `Copy ${entry.label || entry.value || "value"}`
          );

          const triggerCopy = async () => {
            const ok = await copyToClipboard(entry.copyValue);
            copyBtn.textContent = ok ? "COPIED" : "FAILED";
            copyBtn.classList.toggle("is-copied", ok);
            showToast(ok ? `Copied ${entry.copyValue}` : "Copy unavailable");
            window.setTimeout(() => {
              copyBtn.textContent = "COPY";
              copyBtn.classList.remove("is-copied");
            }, 1600);
          };

          copyBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            triggerCopy();
          });
          row.addEventListener("click", triggerCopy);
          row.style.cursor = "pointer";

          actions.appendChild(copyBtn);
          row.append(main, actions);
          commsLinksEl.appendChild(row);
        } else {
          const staticItem = document.createElement("div");
          staticItem.className = "comms-item";

          const main = document.createElement("div");
          main.className = "comms-main";
          main.append(...makeMainContent());

          staticItem.appendChild(main);
          commsLinksEl.appendChild(staticItem);
        }
      }
    }
  }

  // Live timezone clock.
  let clockFormatter = null;
  try {
    clockFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: SITE_CONFIG.timezone || "Asia/Singapore",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    clockFormatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }

  const clockEl = document.getElementById("live-clock");
  function updateClock() {
    if (!clockEl) return;
    let formatted = clockFormatter.format(new Date());
    if (formatted.startsWith("24:")) {
      formatted = `00:${formatted.slice(3)}`;
    }
    clockEl.textContent = formatted;
  }

  // Build waypoint navigation lists (desktop rail + mobile bar).
  const railButtons = [];
  const mobileButtons = [];

  function buildWaypointNav() {
    if (railListEl) {
      railListEl.replaceChildren();
      for (const wp of waypoints) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "waypoint-btn";
        btn.dataset.waypointId = wp.id;
        btn.setAttribute("aria-label", `Jump to ${wp.code} ${wp.label}`);

        const dot = document.createElement("span");
        dot.className = "waypoint-dot";
        dot.setAttribute("aria-hidden", "true");

        const code = document.createElement("span");
        code.className = "waypoint-code";
        code.textContent = wp.code;

        const label = document.createElement("span");
        label.className = "waypoint-label";
        label.textContent = wp.label;

        btn.append(code, label, dot);
        btn.addEventListener("click", () => jumpToProgress(wp.target));
        li.appendChild(btn);
        railListEl.appendChild(li);
        railButtons.push({ id: wp.id, el: btn });
      }
    }

    if (mobileListEl) {
      mobileListEl.replaceChildren();
      for (const wp of waypoints) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mobile-waypoint-btn";
        btn.dataset.waypointId = wp.id;
        btn.setAttribute("aria-label", `Jump to ${wp.code} ${wp.label}`);

        const code = document.createElement("span");
        code.className = "waypoint-code";
        code.textContent = wp.code;

        const label = document.createElement("span");
        label.className = "waypoint-label";
        label.textContent = wp.label;

        btn.append(code, label);
        btn.addEventListener("click", () => jumpToProgress(wp.target));
        mobileListEl.appendChild(btn);
        mobileButtons.push({ id: wp.id, el: btn });
      }
    }
  }

  // UI & Visor state with persistence.
  let uiVisible = readStoredBool(STORAGE_UI_KEY, true);
  let visorEnabled = readStoredBool(STORAGE_VISOR_KEY, true);
  let sceneController = null;

  function applyUiVisibility() {
    body.classList.toggle("ui-hidden", !uiVisible);
    if (uiToggleBtn) uiToggleBtn.setAttribute("aria-pressed", String(uiVisible));
    if (uiToggleLabel) uiToggleLabel.textContent = uiVisible ? "UI: ON" : "UI: OFF";
  }

  function applyVisorEnabled() {
    body.classList.toggle("visor-on", visorEnabled);
    body.classList.toggle("visor-off", !visorEnabled);
    if (visorToggleBtn) {
      visorToggleBtn.setAttribute("aria-pressed", String(visorEnabled));
    }
    if (visorToggleLabel) {
      visorToggleLabel.textContent = visorEnabled ? "VISOR: ON" : "VISOR: OFF";
    }
    sceneController?.setVisorEnabled?.(visorEnabled);
  }

  uiToggleBtn?.addEventListener("click", () => {
    uiVisible = !uiVisible;
    writeStoredBool(STORAGE_UI_KEY, uiVisible);
    applyUiVisibility();
  });

  visorToggleBtn?.addEventListener("click", () => {
    visorEnabled = !visorEnabled;
    writeStoredBool(STORAGE_VISOR_KEY, visorEnabled);
    applyVisorEnabled();
  });

  // Scroll inertia, virtual mouse-wheel engine, and cancellable transitions.
  let currentScrollY = clamp(window.scrollY, 0, getMaxScroll());
  let virtualScrollY = currentScrollY;
  let targetProgress = clamp01(currentScrollY / getMaxScroll());
  let smoothProgress = targetProgress;
  let settleTimer = null;
  let activeTransition = null;
  let lastProgrammaticY = null;
  let pendingSettleAfterGlide = false;

  function cancelSettle({ syncScroll = true } = {}) {
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    }
    pendingSettleAfterGlide = false;
    if (activeTransition !== null) {
      activeTransition = null;
      if (syncScroll) {
        currentScrollY = clamp(window.scrollY, 0, getMaxScroll());
        virtualScrollY = currentScrollY;
        lastProgrammaticY = currentScrollY;
      }
    } else if (syncScroll && Math.abs(virtualScrollY - currentScrollY) > 0.25) {
      currentScrollY = clamp(window.scrollY, 0, getMaxScroll());
      virtualScrollY = currentScrollY;
      lastProgrammaticY = currentScrollY;
    }
  }

  function startSettleTo(goalProgress) {
    const maxScroll = getMaxScroll();
    const clampedGoal = clamp01(goalProgress);
    const startY = clamp(window.scrollY, 0, maxScroll);
    const targetY = clampedGoal * maxScroll;
    if (Math.abs(targetY - startY) < 1) return;

    const deltaProgress = Math.abs(targetY - startY) / maxScroll;
    activeTransition = {
      startY,
      targetY,
      startTime: null,
      duration: Math.min(820, Math.max(460, 380 + deltaProgress * 1900)),
      easing: easeInOutSineCubic,
      isExplicitJump: false,
      fromWaypointId: null,
      toWaypointId: null,
    };
  }

  function jumpToProgress(goalProgress) {
    cancelSettle({ syncScroll: true });
    const maxScroll = getMaxScroll();
    const clampedGoal = clamp01(goalProgress);
    const startY = clamp(window.scrollY, 0, maxScroll);
    const targetY = clampedGoal * maxScroll;
    targetProgress = clampedGoal;

    if (Math.abs(targetY - startY) < 1) {
      currentScrollY = targetY;
      virtualScrollY = targetY;
      return;
    }

    const deltaProgress = Math.abs(targetY - startY) / maxScroll;
    const fromWaypointId =
      findNearestWaypoint(startY / maxScroll, waypoints)?.id ?? null;
    const toWaypointId =
      findNearestWaypoint(clampedGoal, waypoints)?.id ?? null;

    activeTransition = {
      startY,
      targetY,
      startTime: null,
      duration:
        Math.min(2450, Math.max(1250, 820 + deltaProgress * 1650)) *
        (reducedMotion ? 0.8 : 1),
      easing: easeInOutSineCubic,
      isExplicitJump: true,
      fromWaypointId,
      toWaypointId,
    };
  }

  function scheduleWaypointSettle() {
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
    }
    settleTimer = window.setTimeout(() => {
      settleTimer = null;
      if (activeTransition) return;
      if (Math.abs(virtualScrollY - currentScrollY) >= 2.0) return;
      const maxScroll = getMaxScroll();
      const currentProgress = clamp01(window.scrollY / maxScroll);
      let captured = null;
      let capturedDist = Number.POSITIVE_INFINITY;
      for (const wp of waypoints) {
        const dist = Math.abs(currentProgress - wp.target);
        if (dist <= wp.captureRadius && dist < capturedDist) {
          captured = wp;
          capturedDist = dist;
        }
      }
      if (captured && capturedDist > SETTLE_EPSILON) {
        startSettleTo(captured.target);
      }
    }, SETTLE_DELAY_MS);
  }

  function onWheel(event) {
    // Allow browser pinch-to-zoom gestures untouched.
    if (event.ctrlKey || event.metaKey) return;

    // Lock wheel scrolling inside #repos-list so repos never move the spaceship.
    const reposList = event.target?.closest?.("#repos-list");
    if (reposList) {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      pendingSettleAfterGlide = false;
      const canScrollList = reposList.scrollHeight > reposList.clientHeight + 1;
      const atTop = reposList.scrollTop <= 0;
      const atBottom =
        reposList.scrollTop + reposList.clientHeight >=
        reposList.scrollHeight - 1;
      if (
        !canScrollList ||
        (event.deltaY < 0 && atTop) ||
        (event.deltaY > 0 && atBottom)
      ) {
        event.preventDefault();
      }
      return;
    }

    event.preventDefault();

    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    }

    if (activeTransition !== null) {
      activeTransition = null;
      currentScrollY = clamp(window.scrollY, 0, getMaxScroll());
      virtualScrollY = currentScrollY;
      lastProgrammaticY = currentScrollY;
    }

    let rawDelta = event.deltaY;
    if (event.deltaMode === 1) {
      rawDelta *= 40;
    } else if (event.deltaMode === 2) {
      rawDelta *= window.innerHeight;
    }
    if (rawDelta === 0) return;

    const boost =
      event.deltaMode === 1 || Math.abs(rawDelta) >= 48 ? 2.4 : 1.45;
    const maxStep = window.innerHeight * 0.85;
    const step = clamp(rawDelta * boost, -maxStep, maxStep);
    const maxScroll = getMaxScroll();

    virtualScrollY = clamp(virtualScrollY + step, 0, maxScroll);
    pendingSettleAfterGlide = true;
  }

  window.addEventListener("wheel", onWheel, { passive: false });

  window.addEventListener(
    "scroll",
    () => {
      if (activeTransition) return;
      const y = window.scrollY;
      if (
        lastProgrammaticY !== null &&
        Math.abs(y - lastProgrammaticY) <= 2
      ) {
        return;
      }
      lastProgrammaticY = null;
      pendingSettleAfterGlide = false;
      const maxScroll = getMaxScroll();
      currentScrollY = clamp(y, 0, maxScroll);
      virtualScrollY = currentScrollY;
      targetProgress = clamp01(currentScrollY / maxScroll);
      scheduleWaypointSettle();
    },
    { passive: true }
  );

  window.addEventListener(
    "resize",
    () => {
      const maxScroll = getMaxScroll();
      currentScrollY = clamp(window.scrollY, 0, maxScroll);
      virtualScrollY = clamp(virtualScrollY, 0, maxScroll);
      targetProgress = clamp01(currentScrollY / maxScroll);
    },
    { passive: true }
  );

  // Immediately cancel pending/active transitions on direct touch/pointer input.
  for (const evt of ["touchstart", "pointerdown"]) {
    window.addEventListener(evt, () => cancelSettle({ syncScroll: true }), {
      passive: true,
    });
  }

  window.addEventListener("keydown", (event) => {
    cancelSettle({ syncScroll: true });

    const active = document.activeElement;
    const tag = active?.tagName || "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      active?.isContentEditable ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    ) {
      return;
    }

    if (event.key === "h" || event.key === "H") {
      event.preventDefault();
      uiVisible = !uiVisible;
      writeStoredBool(STORAGE_UI_KEY, uiVisible);
      applyUiVisibility();
      return;
    }

    if (!waypoints.length) return;
    const current = clamp01(window.scrollY / getMaxScroll());

    if (event.key === "ArrowDown" || event.key === "PageDown") {
      event.preventDefault();
      const next =
        waypoints.find((wp) => wp.target > current + 0.025) ||
        waypoints[waypoints.length - 1];
      jumpToProgress(next.target);
      return;
    }

    if (event.key === "ArrowUp" || event.key === "PageUp") {
      event.preventDefault();
      const prev =
        [...waypoints].reverse().find((wp) => wp.target < current - 0.025) ||
        waypoints[0];
      jumpToProgress(prev.target);
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      jumpToProgress(0);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      jumpToProgress(0.97);
    }
  });

  backToDockBtn?.addEventListener("click", () => jumpToProgress(0));
  scrollCueEl?.addEventListener("click", () => {
    const firstSection = waypoints[1]?.target ?? 0.31;
    jumpToProgress(firstSection);
  });

  // Cache section elements for smooth opacity/transform updates.
  const sectionStates = waypoints
    .filter((wp) => wp.sectionId)
    .map((wp) => ({
      wp,
      el: document.getElementById(wp.sectionId),
      lastOpacity: -1,
    }))
    .filter((item) => Boolean(item.el));

  let lastTelemetryCode = "";
  let lastTelemetryAlt = "";
  let lastTelemetryVel = "";
  let lastActiveWaypointId = "";
  let lastVistaPure = null;
  let lastSunriseKey = -1;
  let lastCueOpacity = -1;

  function applyAtmosphere({ sunrise = 0 } = {}) {
    const s = clamp01(sunrise);
    const key = Math.round(s * 1000);
    if (key === lastSunriseKey) return;
    lastSunriseKey = key;

    // Cool teal-obsidian at eclipse -> warm amber-slate at planetary sunrise.
    const bgR = Math.round(lerp(9, 22, s));
    const bgG = Math.round(lerp(14, 16, s));
    const bgB = Math.round(lerp(24, 18, s));
    const bgA = lerp(0.78, 0.80, s).toFixed(2);

    const brR = Math.round(lerp(79, 242, s));
    const brG = Math.round(lerp(209, 166, s));
    const brB = Math.round(lerp(197, 90, s));
    const brA = lerp(0.28, 0.42, s).toFixed(2);

    const acR = Math.round(lerp(79, 242, s));
    const acG = Math.round(lerp(209, 166, s));
    const acB = Math.round(lerp(197, 90, s));

    rootStyle.setProperty("--sunrise", s.toFixed(3));
    rootStyle.setProperty("--glass-bg", `rgba(${bgR}, ${bgG}, ${bgB}, ${bgA})`);
    rootStyle.setProperty("--glass-border", `rgba(${brR}, ${brG}, ${brB}, ${brA})`);
    rootStyle.setProperty("--accent-live", `rgb(${acR}, ${acG}, ${acB})`);
  }

  function updateHudForProgress(progress) {
    // Telemetry readout (quantized DOM writes).
    const telemetry = interpolateTelemetry(progress, waypoints);
    if (telemetryCodeEl && telemetry.code !== lastTelemetryCode) {
      lastTelemetryCode = telemetry.code;
      telemetryCodeEl.textContent = telemetry.code;
    }
    const altStr = `${telemetry.altKm.toFixed(1)} KM`;
    if (telemetryAltEl && altStr !== lastTelemetryAlt) {
      lastTelemetryAlt = altStr;
      telemetryAltEl.textContent = altStr;
    }
    const velStr = `${telemetry.velKms.toFixed(2)} KM/S`;
    if (telemetryVelEl && velStr !== lastTelemetryVel) {
      lastTelemetryVel = velStr;
      telemetryVelEl.textContent = velStr;
    }

    // Active waypoint across rail and mobile bar.
    const activeWp = findNearestWaypoint(progress, waypoints);
    if (activeWp && activeWp.id !== lastActiveWaypointId) {
      lastActiveWaypointId = activeWp.id;
      for (const item of railButtons) {
        const active = item.id === activeWp.id;
        item.el.classList.toggle("active", active);
        if (active) {
          item.el.setAttribute("aria-current", "step");
        } else {
          item.el.removeAttribute("aria-current");
        }
      }
      for (const item of mobileButtons) {
        const active = item.id === activeWp.id;
        item.el.classList.toggle("active", active);
        if (active) {
          item.el.setAttribute("aria-current", "step");
        } else {
          item.el.removeAttribute("aria-current");
        }
      }
    }

    // Pure vista body state & scroll cue fade.
    const isVistaPure = progress < pureViewEnd;
    if (isVistaPure !== lastVistaPure) {
      lastVistaPure = isVistaPure;
      body.classList.toggle("vista-pure", isVistaPure);
    }
    if (scrollCueEl) {
      const cueOpacity = Math.round((1 - smoothstep((progress - 0.015) / 0.095)) * 100) / 100;
      if (cueOpacity !== lastCueOpacity) {
        lastCueOpacity = cueOpacity;
        scrollCueEl.style.opacity = String(cueOpacity);
        scrollCueEl.style.pointerEvents = cueOpacity > 0.2 ? "auto" : "none";
      }
    }

    // Section card opacity, vertical parallax lift, and interactivity.
    const suppressIntermediate = Boolean(activeTransition?.isExplicitJump);
    for (const item of sectionStates) {
      const isIntermediate =
        suppressIntermediate &&
        item.wp.id !== activeTransition.fromWaypointId &&
        item.wp.id !== activeTransition.toWaypointId;
      const rawOpacity = isIntermediate
        ? 0
        : computeSectionOpacity(progress, item.wp);
      const opacity = Math.round(rawOpacity * 1000) / 1000;
      if (opacity === item.lastOpacity) continue;
      item.lastOpacity = opacity;

      const el = item.el;
      const center = (item.wp.holdStart + item.wp.holdEnd) * 0.5;
      const offsetDir = progress < center ? 1 : -1;
      const shiftY = (1 - opacity) * 22 * offsetDir;
      const scale = lerp(0.986, 1.0, opacity);

      el.style.opacity = String(opacity);
      el.style.transform = isMobileLayout
        ? `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
        : `translateY(-50%) translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      el.classList.toggle("is-visible", opacity > 0.08);
      el.style.pointerEvents = opacity > 0.35 ? "auto" : "none";
      const hidden = opacity <= 0.15;
      if (hidden && el.contains(document.activeElement)) {
        document.activeElement.blur?.();
      }
      el.setAttribute("aria-hidden", String(hidden));
    }
  }

  // Main animation loop.
  let rafId = null;
  let lastFrameTime = performance.now();

  function tick(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    const maxScroll = getMaxScroll();

    let isDirectFlight = false;

    if (activeTransition) {
      if (activeTransition.startTime === null) {
        activeTransition.startTime = now;
      }
      const elapsed = Math.max(0, now - activeTransition.startTime);
      const t = clamp01(elapsed / activeTransition.duration);
      const eased = activeTransition.easing(t);
      const nextY =
        t >= 1
          ? activeTransition.targetY
          : lerp(activeTransition.startY, activeTransition.targetY, eased);
      virtualScrollY = nextY;
      currentScrollY = nextY;
      lastProgrammaticY = nextY;
      window.scrollTo({ top: nextY, behavior: "instant" });
      targetProgress = clamp01(nextY / maxScroll);
      if (activeTransition.isExplicitJump) {
        isDirectFlight = true;
        smoothProgress = targetProgress;
      }
      if (t >= 1) {
        smoothProgress = targetProgress;
        activeTransition = null;
      }
    } else {
      if (Math.abs(virtualScrollY - currentScrollY) > 0.25) {
        currentScrollY +=
          (virtualScrollY - currentScrollY) * (1 - Math.exp(-dt * 5.8));
        currentScrollY = clamp(currentScrollY, 0, maxScroll);
        lastProgrammaticY = currentScrollY;
        window.scrollTo({ top: currentScrollY, behavior: "instant" });
        targetProgress = clamp01(currentScrollY / maxScroll);
      }
      if (
        pendingSettleAfterGlide &&
        Math.abs(virtualScrollY - currentScrollY) < 2.0
      ) {
        pendingSettleAfterGlide = false;
        scheduleWaypointSettle();
      }
    }

    if (!isDirectFlight) {
      const damp = 1 - Math.exp(-dt * 12.0);
      smoothProgress += (targetProgress - smoothProgress) * damp;
      if (Math.abs(targetProgress - smoothProgress) < 0.00015) {
        smoothProgress = targetProgress;
      }
    }

    sceneController?.setProgress?.(smoothProgress);
    updateHudForProgress(smoothProgress);

    // Fallback CSS sunrise progression if WebGL scene is unavailable.
    if (!sceneController) {
      const sStart = SITE_CONFIG.timeline?.sunriseStart ?? 0.66;
      const sEnd = SITE_CONFIG.timeline?.sunriseEnd ?? 1.0;
      const fallbackSunrise = smoothstep((smoothProgress - sStart) / Math.max(1e-4, sEnd - sStart));
      applyAtmosphere({ sunrise: fallbackSunrise });
    }

    rafId = window.requestAnimationFrame(tick);
  }

  // Initialize everything.
  hydrateContent();
  buildWaypointNav();
  applyUiVisibility();
  applyVisorEnabled();
  updateClock();
  const clockInterval = window.setInterval(updateClock, 1000);
  updateHudForProgress(smoothProgress);
  initGitHubRepos(SITE_CONFIG);

  // Boot overlay fade controller (idempotent with 4.5s fail-safe).
  let bootFinished = false;
  let bootTimeout = null;

  function finishBoot({ webgl = false } = {}) {
    if (webgl) {
      stageEl?.classList.add("webgl-ready");
    }
    if (bootFinished) return;
    bootFinished = true;
    if (bootTimeout !== null) {
      window.clearTimeout(bootTimeout);
      bootTimeout = null;
    }
    window.requestAnimationFrame(() => {
      body.classList.remove("is-booting");
      bootScreenEl?.setAttribute("aria-hidden", "true");
    });
  }

  bootTimeout = window.setTimeout(() => {
    finishBoot({ webgl: false });
  }, 4500);

  // Initialize WebGL orbital scene (non-blocking fallback if unsupported).
  if (canvasEl) {
    initOrbitalScene(canvasEl, SITE_CONFIG.timeline, {
      onReady: () => {
        finishBoot({ webgl: true });
      },
      onError: (err) => {
        console.warn("Orbital WebGL scene unavailable; using CSS fallback.", err);
        finishBoot({ webgl: false });
      },
      onAtmosphere: (state) => {
        applyAtmosphere(state || {});
      },
    })
      .then((controller) => {
        if (!controller) {
          finishBoot({ webgl: false });
          return;
        }
        sceneController = controller;
        sceneController.setVisorEnabled?.(visorEnabled);
        sceneController.setProgress?.(smoothProgress);
      })
      .catch((err) => {
        console.warn("Failed to initialize orbital scene.", err);
        finishBoot({ webgl: false });
      });
  } else {
    finishBoot({ webgl: false });
  }

  rafId = window.requestAnimationFrame(tick);

  window.addEventListener("pagehide", () => {
    window.clearInterval(clockInterval);
    if (bootTimeout !== null) {
      window.clearTimeout(bootTimeout);
      bootTimeout = null;
    }
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    cancelSettle();
    sceneController?.dispose?.();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
