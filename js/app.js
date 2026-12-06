(() => {
  const REFRESH_MS = 6000;
  const MAX_POINTS = 20;
  const AUTH_KEY = "sct_session_v1";
  const VALID_USER = "ADMIN";
  const VALID_PASS = "ADMIN123";

  const ROOMS = {
    a101: {
      id: "a101",
      code: "A-101",
      label: "Crowded Lecture Hall",
      capacity: 40,
      topic: "campus/room-a101/sensors",
      baseline: {
        temperature: 27.4,
        humidity: 66,
        light: 640,
        occupancy: 36,
      },
      ranges: {
        temperature: [26.8, 28.5],
        humidity: [62, 70],
        light: [550, 720],
        occupancy: [34, 38],
      },
      // Room-aware thresholds (crowded hall naturally runs warmer/humid)
      limits: {
        temperature: { min: 20, max: 27.5, warnLow: 18, warnHigh: 28.8, unit: "°C" },
        humidity: { min: 40, max: 65, warnLow: 30, warnHigh: 72, unit: "%" },
        light: { min: 300, max: 750, warnLow: 180, warnHigh: 900, unit: "lux" },
        occupancy: { min: 0, max: 36, warnLow: 0, warnHigh: 38, unit: "people" },
      },
    },
    b204: {
      id: "b204",
      code: "B-204",
      label: "Standard Classroom",
      capacity: 32,
      topic: "campus/room-b204/sensors",
      baseline: {
        temperature: 23.4,
        humidity: 50,
        light: 500,
        occupancy: 19,
      },
      ranges: {
        temperature: [22.5, 24.2],
        humidity: [46, 54],
        light: [420, 580],
        occupancy: [16, 22],
      },
      limits: {
        temperature: { min: 20, max: 26, warnLow: 18, warnHigh: 28, unit: "°C" },
        humidity: { min: 40, max: 60, warnLow: 30, warnHigh: 70, unit: "%" },
        light: { min: 300, max: 700, warnLow: 180, warnHigh: 850, unit: "lux" },
        occupancy: { min: 0, max: 28, warnLow: 0, warnHigh: 31, unit: "people" },
      },
    },
    c102: {
      id: "c102",
      code: "C-102",
      label: "Lab / Quiet Room",
      capacity: 28,
      topic: "campus/room-c102/sensors",
      baseline: {
        temperature: 21.2,
        humidity: 42,
        light: 85,
        occupancy: 1,
      },
      ranges: {
        temperature: [20.5, 22.0],
        humidity: [38, 46],
        light: [40, 140],
        occupancy: [0, 4],
      },
      limits: {
        temperature: { min: 20, max: 26, warnLow: 17, warnHigh: 28, unit: "°C" },
        humidity: { min: 35, max: 60, warnLow: 28, warnHigh: 70, unit: "%" },
        // Low light is expected when empty — don't alert on dim/off lighting
        light: { min: 0, max: 500, warnLow: 0, warnHigh: 800, unit: "lux" },
        occupancy: { min: 0, max: 20, warnLow: 0, warnHigh: 26, unit: "people" },
      },
    },
  };

  const els = {
    loginScreen: document.getElementById("loginScreen"),
    appShell: document.getElementById("appShell"),
    loginForm: document.getElementById("loginForm"),
    loginUser: document.getElementById("loginUser"),
    loginPass: document.getElementById("loginPass"),
    loginError: document.getElementById("loginError"),
    loginProgress: document.getElementById("loginProgress"),
    loginProgressTitle: document.getElementById("loginProgressTitle"),
    loginProgressDetail: document.getElementById("loginProgressDetail"),
    loginSubmitBtn: document.getElementById("loginSubmitBtn"),
    togglePass: document.getElementById("togglePass"),
    logoutBtn: document.getElementById("logoutBtn"),
    lastUpdate: document.getElementById("lastUpdate"),
    classroomStatus: document.getElementById("classroomStatus"),
    statusMessage: document.getElementById("statusMessage"),
    activeRoomLabel: document.getElementById("activeRoomLabel"),
    mqttStatus: document.getElementById("mqttStatus"),
    mqttTopic: document.getElementById("mqttTopic"),
    tempValue: document.getElementById("tempValue"),
    humValue: document.getElementById("humValue"),
    lightValue: document.getElementById("lightValue"),
    occValue: document.getElementById("occValue"),
    tempMeter: document.getElementById("tempMeter"),
    humMeter: document.getElementById("humMeter"),
    lightMeter: document.getElementById("lightMeter"),
    occMeter: document.getElementById("occMeter"),
    tempBadge: document.getElementById("tempBadge"),
    humBadge: document.getElementById("humBadge"),
    lightBadge: document.getElementById("lightBadge"),
    occBadge: document.getElementById("occBadge"),
    occHint: document.getElementById("occHint"),
    alertList: document.getElementById("alertList"),
    alertCount: document.getElementById("alertCount"),
    energyTip: document.getElementById("energyTip"),
    mqttLog: document.getElementById("mqttLog"),
    clearLog: document.getElementById("clearLog"),
    canvas: document.getElementById("historyChart"),
  };

  let activeRoomId = "a101";
  let tickTimer = null;
  const roomState = {};
  const roomHistory = {};

  Object.keys(ROOMS).forEach((id) => {
    const room = ROOMS[id];
    roomState[id] = { ...room.baseline };
    roomHistory[id] = {
      temperature: [],
      humidity: [],
      light: [],
      labels: [],
    };
  });

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function round(value, digits = 1) {
    const p = 10 ** digits;
    return Math.round(value * p) / p;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function nowStamp() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function isoStamp() {
    return new Date().toISOString();
  }

  function activeRoom() {
    return ROOMS[activeRoomId];
  }

  function classify(room, metric, value) {
    const lim = room.limits[metric];
    if (value < lim.warnLow || value > lim.warnHigh) return "danger";
    if (value < lim.min || value > lim.max) return "warn";
    return "ok";
  }

  function setBadge(el, level) {
    el.className = "badge";
    if (level === "warn") {
      el.classList.add("warn");
      el.textContent = "WARN";
    } else if (level === "danger") {
      el.classList.add("danger");
      el.textContent = "ALERT";
    } else {
      el.textContent = "OK";
    }
  }

  function meterPercent(metric, value, capacity) {
    const ranges = {
      temperature: [15, 35],
      humidity: [20, 85],
      light: [0, 1000],
      occupancy: [0, capacity],
    };
    const [min, max] = ranges[metric];
    return Math.max(4, Math.min(100, ((value - min) / (max - min)) * 100));
  }

  function flashCard(metric) {
    const card = document.querySelector(`[data-metric="${metric}"]`);
    if (!card) return;
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
  }

  function seedHistory(roomId) {
    const room = ROOMS[roomId];
    const history = roomHistory[roomId];
    history.temperature = [];
    history.humidity = [];
    history.light = [];
    history.labels = [];

    let temp = room.baseline.temperature;
    let hum = room.baseline.humidity;
    let light = room.baseline.light;
    let occ = room.baseline.occupancy;
    const now = Date.now();

    for (let i = MAX_POINTS - 1; i >= 0; i -= 1) {
      const sample = stepReading(room, { temperature: temp, humidity: hum, light, occupancy: occ });
      temp = sample.temperature;
      hum = sample.humidity;
      light = sample.light;
      occ = sample.occupancy;

      history.temperature.push(sample.temperature);
      history.humidity.push(sample.humidity);
      history.light.push(sample.light / 10);
      history.labels.push(
        new Date(now - i * REFRESH_MS).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    }

    roomState[roomId] = {
      temperature: history.temperature[history.temperature.length - 1],
      humidity: history.humidity[history.humidity.length - 1],
      light: Math.round(history.light[history.light.length - 1] * 10),
      occupancy: Math.round(occ),
    };
  }

  function pushHistory(roomId, reading) {
    const history = roomHistory[roomId];
    history.temperature.push(reading.temperature);
    history.humidity.push(reading.humidity);
    history.light.push(reading.light / 10);
    history.labels.push(nowStamp());

    while (history.temperature.length > MAX_POINTS) {
      history.temperature.shift();
      history.humidity.shift();
      history.light.shift();
      history.labels.shift();
    }
  }

  function stepReading(room, current) {
    const [tMin, tMax] = room.ranges.temperature;
    const [hMin, hMax] = room.ranges.humidity;
    const [lMin, lMax] = room.ranges.light;
    const [oMin, oMax] = room.ranges.occupancy;

    // Occupancy: occasional ±1, usually stays put
    let occupancy = current.occupancy;
    if (Math.random() < 0.28) {
      occupancy += Math.random() < 0.5 ? -1 : 1;
    }
    occupancy = Math.round(clamp(occupancy, oMin, oMax));

    // Occupancy gently correlates temp/humidity upward
    const occRatio = occupancy / Math.max(1, room.capacity);
    const heatBias = (occRatio - 0.35) * 0.18;
    const humBias = (occRatio - 0.35) * 0.7;

    let temperature = current.temperature + rand(-0.22, 0.22) + heatBias * 0.08;
    let humidity = current.humidity + rand(-0.9, 0.9) + humBias * 0.15;
    let light = current.light + rand(-18, 18);

    // Empty / near-empty rooms keep lighting low
    if (occupancy <= 2) {
      light = current.light + rand(-12, 8);
      const targetLight = clamp(light, lMin, Math.min(lMax, 120));
      light = current.light * 0.7 + targetLight * 0.3;
    }

    // Soft pull back toward room baseline band (mean-reversion)
    const tMid = (tMin + tMax) / 2;
    const hMid = (hMin + hMax) / 2;
    const lMid = (lMin + lMax) / 2;
    temperature += (tMid - temperature) * 0.08;
    humidity += (hMid - humidity) * 0.08;
    light += (lMid - light) * 0.07;

    temperature = round(clamp(temperature, tMin - 0.15, tMax + 0.2), 1);
    humidity = Math.round(clamp(humidity, hMin - 1, hMax + 1));
    light = Math.round(clamp(light, lMin, lMax));

    return { temperature, humidity, light, occupancy };
  }

  function drawChart() {
    const canvas = els.canvas;
    if (!canvas) return;

    const history = roomHistory[activeRoomId];
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 900;
    const height = window.matchMedia("(max-width: 720px)").matches ? 220 : 280;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "rgba(7, 16, 24, 0.35)";
    ctx.fillRect(0, 0, width, height);

    const pad = { top: 20, right: 14, bottom: 24, left: 32 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    ctx.strokeStyle = "rgba(145, 163, 190, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = pad.top + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
    }

    const series = [
      { key: "temperature", color: "#2dd4bf" },
      { key: "humidity", color: "#38bdf8" },
      { key: "light", color: "#fbbf24" },
    ];

    series.forEach(({ key, color }) => {
      const data = history[key];
      if (data.length < 2) return;

      const min = Math.min(...data) - 1.5;
      const max = Math.max(...data) + 1.5;
      const span = Math.max(1, max - min);

      ctx.beginPath();
      data.forEach((value, index) => {
        const x = pad.left + (plotW / Math.max(1, data.length - 1)) * index;
        const y = pad.top + plotH - ((value - min) / span) * plotH;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.stroke();

      const last = data[data.length - 1];
      const lx = pad.left + plotW;
      const ly = pad.top + plotH - ((last - min) / span) * plotH;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  function buildAlerts(room, reading) {
    const alerts = [];
    const checks = [
      ["temperature", reading.temperature, "Temperature"],
      ["humidity", reading.humidity, "Humidity"],
      ["light", reading.light, "Light level"],
      ["occupancy", reading.occupancy, "Occupancy"],
    ];

    checks.forEach(([key, value, label]) => {
      const level = classify(room, key, value);
      if (level === "ok") return;
      const lim = room.limits[key];
      const text =
        level === "danger"
          ? `${room.code}: ${label} critical at ${value}${lim.unit}`
          : `${room.code}: ${label} outside comfort band (${value}${lim.unit})`;
      alerts.push({ level, text });
    });

    return alerts;
  }

  function renderAlerts(alerts) {
    els.alertCount.textContent = String(alerts.length);
    if (!alerts.length) {
      els.alertList.innerHTML =
        '<li class="empty-state">No active alerts. Classroom looks stable.</li>';
      return;
    }
    els.alertList.innerHTML = alerts
      .map((alert) => `<li class="${alert.level}">${alert.text}</li>`)
      .join("");
  }

  function updateStatus(room, alerts) {
    if (alerts.some((a) => a.level === "danger")) {
      els.classroomStatus.textContent = "Attention Required";
      els.statusMessage.textContent =
        "One or more sensors crossed critical operating thresholds for this room.";
      els.mqttStatus.textContent = "Connected · Alerting";
      return;
    }

    if (alerts.some((a) => a.level === "warn")) {
      els.classroomStatus.textContent = "Watch Conditions";
      els.statusMessage.textContent =
        "Comfort limits are drifting. Review recommendations for this classroom.";
      els.mqttStatus.textContent = "Connected · Monitoring";
      return;
    }

    els.classroomStatus.textContent = "Normal Conditions";
    els.statusMessage.textContent =
      "Live telemetry stream is healthy. Monitoring environmental conditions.";
    els.mqttStatus.textContent = "Connected";
  }

  function pickEnergyTip(room, reading, alerts) {
    if (room.id === "c102" || reading.occupancy <= 3) {
      if (reading.light > 120) {
        return `${room.code} is nearly empty with lights still active — switch fixtures to eco/off and reduce HVAC load.`;
      }
      return `${room.code} is idle. Keep lighting off and hold HVAC in standby to save energy.`;
    }

    if (room.id === "a101" || reading.occupancy / room.capacity >= 0.85) {
      if (reading.temperature >= 27.5 || reading.humidity >= 65) {
        return `${room.code} is densely occupied. Lower HVAC setpoint by 1°C and increase ventilation for 10–15 minutes.`;
      }
      return `${room.code} is near capacity. Maintain airflow and stagger break periods to reduce heat buildup.`;
    }

    if (reading.temperature > 26) {
      return `${room.code}: temperature above comfort — nudge cooling setpoint down 0.5–1°C.`;
    }

    if (reading.humidity > 60) {
      return `${room.code}: humidity elevated — enable fresh-air ventilation cycle.`;
    }

    if (!alerts.length) {
      return `${room.code} is within target bands. Keep current HVAC and lighting schedule.`;
    }

    return `${room.code}: review Condition Watch items and adjust environmental controls as needed.`;
  }

  function appendLog(room, reading, clearFirst = false) {
    if (clearFirst) els.mqttLog.innerHTML = "";

    const payload = {
      room: room.code,
      temp: reading.temperature,
      hum: reading.humidity,
      lux: reading.light,
      occ: reading.occupancy,
      ts: isoStamp(),
    };

    const line = document.createElement("div");
    line.className = "log-line";
    line.innerHTML = `
      <span class="ts">${nowStamp()}</span>
      <span class="payload">${room.topic} ${JSON.stringify(payload)}</span>
    `;
    els.mqttLog.prepend(line);

    while (els.mqttLog.children.length > 16) {
      els.mqttLog.removeChild(els.mqttLog.lastChild);
    }
  }

  function renderReading(room, reading, options = {}) {
    const { seedLog = false, pushPoint = true } = options;

    els.lastUpdate.textContent = nowStamp();
    els.activeRoomLabel.textContent = `Room ${room.code} · ${room.label}`;
    els.mqttTopic.textContent = room.topic;
    els.occHint.textContent = `Capacity ${room.capacity} seats`;

    els.tempValue.textContent = reading.temperature.toFixed(1);
    els.humValue.textContent = String(reading.humidity);
    els.lightValue.textContent = String(reading.light);
    els.occValue.textContent = String(reading.occupancy);

    els.tempMeter.style.width = `${meterPercent("temperature", reading.temperature, room.capacity)}%`;
    els.humMeter.style.width = `${meterPercent("humidity", reading.humidity, room.capacity)}%`;
    els.lightMeter.style.width = `${meterPercent("light", reading.light, room.capacity)}%`;
    els.occMeter.style.width = `${meterPercent("occupancy", reading.occupancy, room.capacity)}%`;

    const levels = {
      temperature: classify(room, "temperature", reading.temperature),
      humidity: classify(room, "humidity", reading.humidity),
      light: classify(room, "light", reading.light),
      occupancy: classify(room, "occupancy", reading.occupancy),
    };

    setBadge(els.tempBadge, levels.temperature);
    setBadge(els.humBadge, levels.humidity);
    setBadge(els.lightBadge, levels.light);
    setBadge(els.occBadge, levels.occupancy);

    ["temperature", "humidity", "light", "occupancy"].forEach(flashCard);

    const alerts = buildAlerts(room, reading);
    renderAlerts(alerts);
    updateStatus(room, alerts);
    els.energyTip.textContent = pickEnergyTip(room, reading, alerts);

    if (pushPoint) pushHistory(room.id, reading);
    drawChart();
    appendLog(room, reading, seedLog);
  }

  function tick() {
    const room = activeRoom();
    const next = stepReading(room, roomState[room.id]);
    roomState[room.id] = next;
    renderReading(room, next, { pushPoint: true });
  }

  function switchRoom(roomId) {
    if (!ROOMS[roomId]) return;
    activeRoomId = roomId;

    document.querySelectorAll(".room-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.room === roomId);
    });

    const room = ROOMS[roomId];
    if (!roomHistory[roomId].temperature.length) {
      seedHistory(roomId);
    }

    renderReading(room, roomState[roomId], { seedLog: true, pushPoint: false });
  }

  function startTelemetry() {
    if (tickTimer) clearInterval(tickTimer);
    Object.keys(ROOMS).forEach(seedHistory);
    switchRoom(activeRoomId);
    tickTimer = setInterval(tick, REFRESH_MS);
  }

  function stopTelemetry() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
  }

  function showApp() {
    els.loginScreen.hidden = true;
    els.appShell.hidden = false;
    startTelemetry();
  }

  function showLogin() {
    stopTelemetry();
    els.appShell.hidden = true;
    els.loginScreen.hidden = false;
    els.loginError.hidden = true;
    els.loginPass.value = "";
    loginBusy = false;
    els.loginProgress.hidden = true;
    els.loginForm.classList.remove("is-loading");
    els.loginSubmitBtn.disabled = false;
    els.loginUser.disabled = false;
    els.loginPass.disabled = false;
    els.loginSubmitBtn.querySelector(".btn-label").textContent = "Sign in to Dashboard";
  }

  function hasSession() {
    try {
      return sessionStorage.getItem(AUTH_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setSession(on) {
    try {
      if (on) sessionStorage.setItem(AUTH_KEY, "1");
      else sessionStorage.removeItem(AUTH_KEY);
    } catch {
      /* ignore */
    }
  }

  let loginBusy = false;

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function setLoginLoading(on, title, detail) {
    const card = els.loginForm;
    card.classList.toggle("is-loading", on);
    els.loginProgress.hidden = !on;
    els.loginSubmitBtn.disabled = on;
    els.loginUser.disabled = on;
    els.loginPass.disabled = on;
    els.loginSubmitBtn.querySelector(".btn-label").textContent = on
      ? "Connecting…"
      : "Sign in to Dashboard";
    if (title) els.loginProgressTitle.textContent = title;
    if (detail) els.loginProgressDetail.textContent = detail;
  }

  async function runLoginSequence() {
    setLoginLoading(true, "Authenticating…", "Verifying operator credentials");
    await wait(900);

    setLoginLoading(true, "Establishing secure session…", "TLS handshake · issuing access token");
    await wait(850);

    setLoginLoading(true, "Connecting to MQTT gateway…", "Subscribing campus sensor topics");
    await wait(900);

    setLoginLoading(true, "Loading classroom telemetry…", "Syncing A-101 · B-204 · C-102");
    await wait(750);

    setSession(true);
    setLoginLoading(false);
    showApp();
  }

  els.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (loginBusy) return;

    const user = els.loginUser.value.trim();
    const pass = els.loginPass.value;

    if (user !== VALID_USER || pass !== VALID_PASS) {
      els.loginError.hidden = false;
      shakeLoginCard();
      return;
    }

    loginBusy = true;
    els.loginError.hidden = true;

    try {
      await runLoginSequence();
    } finally {
      loginBusy = false;
    }
  });

  function shakeLoginCard() {
    const card = document.querySelector(".login-card");
    if (!card) return;
    card.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-4px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 320, easing: "ease-in-out" }
    );
  }

  els.togglePass.addEventListener("click", () => {
    const isPass = els.loginPass.type === "password";
    els.loginPass.type = isPass ? "text" : "password";
    els.togglePass.textContent = isPass ? "Hide" : "Show";
  });

  els.logoutBtn.addEventListener("click", () => {
    setSession(false);
    showLogin();
  });

  document.querySelectorAll(".room-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchRoom(tab.dataset.room));
  });

  els.clearLog.addEventListener("click", () => {
    els.mqttLog.innerHTML = "";
  });

  window.addEventListener("resize", drawChart);

  // Prefill username for smoother demo, password blank
  els.loginUser.value = "ADMIN";

  if (hasSession()) showApp();
  else showLogin();
})();
