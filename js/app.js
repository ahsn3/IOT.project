(() => {
  const LIMITS = {
    temperature: { min: 20, max: 26, warnLow: 18, warnHigh: 28, unit: "°C" },
    humidity: { min: 40, max: 60, warnLow: 30, warnHigh: 70, unit: "%" },
    light: { min: 300, max: 700, warnLow: 200, warnHigh: 900, unit: "lux" },
    occupancy: { min: 0, max: 40, warnLow: 0, warnHigh: 36, unit: "people" },
  };

  const ENERGY_TIPS = [
    "Lights are high while occupancy is low — dim unused zones to cut energy use.",
    "Temperature is above comfort range — lower HVAC setpoint by 1°C.",
    "Humidity is elevated — enable ventilation for 10 minutes.",
    "Classroom is empty — switch lighting to eco mode and reduce HVAC load.",
    "Light levels are strong — use daylight and turn off half the fixtures.",
    "Occupancy is rising — pre-cool the room before peak class hours.",
    "All readings are stable — keep current schedule to avoid wasted energy.",
    "Sensors report mild drift — recalibrate virtual thresholds weekly.",
  ];

  const history = {
    temperature: [],
    humidity: [],
    light: [],
    labels: [],
  };

  const MAX_POINTS = 20;
  const REFRESH_MS = 3000;

  const els = {
    lastUpdate: document.getElementById("lastUpdate"),
    classroomStatus: document.getElementById("classroomStatus"),
    statusMessage: document.getElementById("statusMessage"),
    mqttStatus: document.getElementById("mqttStatus"),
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
    alertList: document.getElementById("alertList"),
    alertCount: document.getElementById("alertCount"),
    energyTip: document.getElementById("energyTip"),
    mqttLog: document.getElementById("mqttLog"),
    clearLog: document.getElementById("clearLog"),
    canvas: document.getElementById("historyChart"),
  };

  let state = {
    temperature: 23.4,
    humidity: 48,
    light: 460,
    occupancy: 18,
  };

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function drift(value, amount, min, max) {
    const next = value + rand(-amount, amount);
    return Math.min(max, Math.max(min, next));
  }

  function round(value, digits = 1) {
    const p = 10 ** digits;
    return Math.round(value * p) / p;
  }

  function nowStamp() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function classify(metric, value) {
    const lim = LIMITS[metric];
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

  function meterPercent(metric, value) {
    const ranges = {
      temperature: [15, 35],
      humidity: [20, 85],
      light: [50, 1000],
      occupancy: [0, 40],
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

  function pushHistory(reading) {
    history.temperature.push(reading.temperature);
    history.humidity.push(reading.humidity);
    history.light.push(reading.light / 10);
    history.labels.push(nowStamp());

    if (history.temperature.length > MAX_POINTS) {
      history.temperature.shift();
      history.humidity.shift();
      history.light.shift();
      history.labels.shift();
    }
  }

  function drawChart() {
    const canvas = els.canvas;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 900;
    const height = 280;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "rgba(7, 16, 24, 0.35)";
    ctx.fillRect(0, 0, width, height);

    const pad = { top: 24, right: 18, bottom: 28, left: 36 };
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

      const min = Math.min(...data) - 2;
      const max = Math.max(...data) + 2;
      const span = Math.max(1, max - min);

      ctx.beginPath();
      data.forEach((value, index) => {
        const x = pad.left + (plotW / Math.max(1, data.length - 1)) * index;
        const y = pad.top + plotH - ((value - min) / span) * plotH;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();

      const last = data[data.length - 1];
      const lx = pad.left + plotW;
      const ly = pad.top + plotH - ((last - min) / span) * plotH;
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  function buildAlerts(reading) {
    const alerts = [];
    const checks = [
      ["temperature", reading.temperature, "Temperature"],
      ["humidity", reading.humidity, "Humidity"],
      ["light", reading.light, "Light level"],
      ["occupancy", reading.occupancy, "Occupancy"],
    ];

    checks.forEach(([key, value, label]) => {
      const level = classify(key, value);
      if (level === "ok") return;
      const lim = LIMITS[key];
      const text =
        level === "danger"
          ? `${label} critical at ${value}${lim.unit}`
          : `${label} outside comfort range: ${value}${lim.unit}`;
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
      .map(
        (alert) =>
          `<li class="${alert.level}">${alert.text}</li>`
      )
      .join("");
  }

  function updateStatus(alerts) {
    if (alerts.some((a) => a.level === "danger")) {
      els.classroomStatus.textContent = "Attention Required";
      els.statusMessage.textContent =
        "One or more simulated sensors crossed critical thresholds.";
      els.mqttStatus.textContent = "Connected · Alerting";
      return;
    }

    if (alerts.some((a) => a.level === "warn")) {
      els.classroomStatus.textContent = "Watch Conditions";
      els.statusMessage.textContent =
        "Comfort limits are drifting. Recommendations are available.";
      els.mqttStatus.textContent = "Connected · Monitoring";
      return;
    }

    els.classroomStatus.textContent = "Normal Conditions";
    els.statusMessage.textContent =
      "Virtual sensors are streaming simulated MQTT readings every 3 seconds.";
    els.mqttStatus.textContent = "Connected";
  }

  function appendLog(reading) {
    const line = document.createElement("div");
    line.className = "log-line";
    line.innerHTML = `
      <span class="ts">${nowStamp()}</span>
      <span class="payload">classroom/sensors {"temp":${reading.temperature},"hum":${reading.humidity},"lux":${reading.light},"occ":${reading.occupancy}}</span>
    `;
    els.mqttLog.prepend(line);

    while (els.mqttLog.children.length > 18) {
      els.mqttLog.removeChild(els.mqttLog.lastChild);
    }
  }

  function pickEnergyTip(reading, alerts) {
    if (reading.occupancy <= 3 && reading.light > 500) return ENERGY_TIPS[0];
    if (reading.temperature > 26) return ENERGY_TIPS[1];
    if (reading.humidity > 60) return ENERGY_TIPS[2];
    if (reading.occupancy === 0) return ENERGY_TIPS[3];
    if (reading.light > 750) return ENERGY_TIPS[4];
    if (reading.occupancy > 28) return ENERGY_TIPS[5];
    if (!alerts.length) return ENERGY_TIPS[6];
    return ENERGY_TIPS[Math.floor(Math.random() * ENERGY_TIPS.length)];
  }

  function renderReading(reading) {
    els.lastUpdate.textContent = nowStamp();

    els.tempValue.textContent = reading.temperature.toFixed(1);
    els.humValue.textContent = String(reading.humidity);
    els.lightValue.textContent = String(reading.light);
    els.occValue.textContent = String(reading.occupancy);

    els.tempMeter.style.width = `${meterPercent("temperature", reading.temperature)}%`;
    els.humMeter.style.width = `${meterPercent("humidity", reading.humidity)}%`;
    els.lightMeter.style.width = `${meterPercent("light", reading.light)}%`;
    els.occMeter.style.width = `${meterPercent("occupancy", reading.occupancy)}%`;

    const levels = {
      temperature: classify("temperature", reading.temperature),
      humidity: classify("humidity", reading.humidity),
      light: classify("light", reading.light),
      occupancy: classify("occupancy", reading.occupancy),
    };

    setBadge(els.tempBadge, levels.temperature);
    setBadge(els.humBadge, levels.humidity);
    setBadge(els.lightBadge, levels.light);
    setBadge(els.occBadge, levels.occupancy);

    ["temperature", "humidity", "light", "occupancy"].forEach(flashCard);

    const alerts = buildAlerts(reading);
    renderAlerts(alerts);
    updateStatus(alerts);
    els.energyTip.textContent = pickEnergyTip(reading, alerts);

    pushHistory(reading);
    drawChart();
    appendLog(reading);
  }

  function nextReading() {
    state = {
      temperature: round(drift(state.temperature, 1.4, 16, 33), 1),
      humidity: Math.round(drift(state.humidity, 4, 25, 80)),
      light: Math.round(drift(state.light, 80, 80, 980)),
      occupancy: Math.round(drift(state.occupancy, 4, 0, 40)),
    };

    // Occasional stronger spikes so alerts appear naturally
    if (Math.random() < 0.18) {
      const spike = ["temperature", "humidity", "light", "occupancy"][
        Math.floor(Math.random() * 4)
      ];
      if (spike === "temperature") state.temperature = round(rand(27.5, 32), 1);
      if (spike === "humidity") state.humidity = Math.round(rand(66, 78));
      if (spike === "light") state.light = Math.round(rand(820, 960));
      if (spike === "occupancy") state.occupancy = Math.round(rand(34, 40));
    }

    renderReading(state);
  }

  els.clearLog.addEventListener("click", () => {
    els.mqttLog.innerHTML = "";
  });

  window.addEventListener("resize", drawChart);

  nextReading();
  setInterval(nextReading, REFRESH_MS);
})();
