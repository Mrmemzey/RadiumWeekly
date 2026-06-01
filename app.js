const API_URL = "https://launcher.radie.app/challenge/active";

const elements = {
  statusDot: document.querySelector("#statusDot"),
  statusText: document.querySelector("#statusText"),
  updatedAt: document.querySelector("#updatedAt"),
  eventName: document.querySelector("#eventName"),
  eventId: document.querySelector("#eventId"),
  startsAt: document.querySelector("#startsAt"),
  endsAt: document.querySelector("#endsAt"),
  timelineFill: document.querySelector("#timelineFill"),
  timelineStart: document.querySelector("#timelineStart"),
  timelineEnd: document.querySelector("#timelineEnd"),
  timeRemaining: document.querySelector("#timeRemaining"),
  challengeCount: document.querySelector("#challengeCount"),
  challengeGrid: document.querySelector("#challengeGrid"),
  challengeTemplate: document.querySelector("#challengeTemplate"),
  dataTree: document.querySelector("#dataTree"),
  jsonPanel: document.querySelector("#jsonPanel"),
  refreshButton: document.querySelector("#refreshButton"),
  copyButton: document.querySelector("#copyButton"),
  heroCanvas: document.querySelector("#heroCanvas")
};

let latestData = null;

function formatDate(value) {
  if (!value) return "-";
  const date = parseApiDate(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

function parseApiDate(value) {
  if (!value || typeof value !== "string") return new Date(value);
  const hasTimezone = /(?:z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(hasTimezone ? value : `${value}Z`);
}

function formatDuration(ms) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

function setStatus(type, text) {
  elements.statusDot.className = `status-dot ${type}`;
  elements.statusText.textContent = text;
}

function renderSummary(data) {
  const starts = parseApiDate(data.startsAt);
  const ends = parseApiDate(data.endsAt);
  const serverNow = data.serverTime ? parseApiDate(data.serverTime) : new Date();
  const validRange = !Number.isNaN(starts.getTime()) && !Number.isNaN(ends.getTime());

  elements.eventName.textContent = data.name ?? "Unnamed weekly";
  elements.eventId.textContent = data.id ?? "-";
  elements.startsAt.textContent = formatDate(data.startsAt);
  elements.endsAt.textContent = formatDate(data.endsAt);
  elements.timelineStart.textContent = formatDate(data.startsAt);
  elements.timelineEnd.textContent = formatDate(data.endsAt);

  if (!validRange) {
    elements.timelineFill.style.width = "0%";
    elements.timeRemaining.textContent = "Schedule unavailable";
    return;
  }

  const total = ends.getTime() - starts.getTime();
  const elapsed = serverNow.getTime() - starts.getTime();
  const progress = total > 0 ? Math.min(100, Math.max(0, (elapsed / total) * 100)) : 0;
  elements.timelineFill.style.width = `${progress}%`;

  if (serverNow < starts) {
    elements.timeRemaining.textContent = "Starts soon";
  } else if (serverNow > ends) {
    elements.timeRemaining.textContent = "Ended";
  } else {
    elements.timeRemaining.textContent = formatDuration(ends.getTime() - serverNow.getTime());
  }
}

function renderChallenges(challenges = []) {
  elements.challengeGrid.replaceChildren();
  elements.challengeCount.textContent = `${challenges.length} ${challenges.length === 1 ? "challenge" : "challenges"}`;

  if (!challenges.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No challenge entries were returned by the endpoint.";
    elements.challengeGrid.append(empty);
    return;
  }

  challenges.forEach((challenge, index) => {
    const node = elements.challengeTemplate.content.cloneNode(true);
    node.querySelector(".challenge-number").textContent = String(index + 1).padStart(2, "0");
    node.querySelector("h3").textContent = challenge.friendlyName || challenge.name || `Challenge ${index + 1}`;
    node.querySelector("p").textContent = challenge.description || "No description was provided.";
    node.querySelector("code").textContent = challenge.name || "unnamed";
    elements.challengeGrid.append(node);
  });
}

function scalarToString(value) {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function makeTree(value, key = "response") {
  const item = document.createElement("li");
  const label = document.createElement("span");
  label.className = "tree-key";
  label.textContent = `${key}: `;
  item.append(label);

  if (value && typeof value === "object") {
    const type = Array.isArray(value) ? `Array(${value.length})` : "Object";
    const meta = document.createElement("span");
    meta.className = "tree-value";
    meta.textContent = type;
    item.append(meta);

    const list = document.createElement("ul");
    list.className = "tree-list";
    Object.entries(value).forEach(([childKey, childValue]) => {
      list.append(makeTree(childValue, childKey));
    });
    item.append(list);
  } else {
    const scalar = document.createElement("span");
    scalar.className = "tree-value";
    scalar.textContent = scalarToString(value);
    item.append(scalar);
  }

  return item;
}

function renderData(data) {
  elements.jsonPanel.textContent = JSON.stringify(data, null, 2);
  const list = document.createElement("ul");
  list.className = "tree-list";
  list.append(makeTree(data));
  elements.dataTree.replaceChildren(list);
}

async function loadChallenge() {
  setStatus("", "Loading active challenge...");
  elements.refreshButton.disabled = true;

  try {
    const response = await fetch(API_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Request failed with HTTP ${response.status}`);
    }

    const data = await response.json();
    latestData = data;
    renderSummary(data);
    renderChallenges(Array.isArray(data.challenges) ? data.challenges : []);
    renderData(data);

    const now = new Date();
    elements.updatedAt.dateTime = now.toISOString();
    elements.updatedAt.textContent = `Updated ${formatDate(now.toISOString())}`;
    setStatus("ready", "Live challenge data loaded");
  } catch (error) {
    console.error(error);
    setStatus("error", "Could not load the endpoint. Check CORS or network access.");
    renderChallenges([]);
    renderData({
      error: error.message,
      endpoint: API_URL
    });
  } finally {
    elements.refreshButton.disabled = false;
  }
}

function drawHero() {
  const canvas = elements.heroCanvas;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#321608");
  bg.addColorStop(0.48, "#17110c");
  bg.addColorStop(1, "#162022");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = 0.36;
  for (let i = 0; i < 12; i += 1) {
    const y = h * 0.38 + i * 34;
    ctx.strokeStyle = i % 2 ? "#ff9f1c" : "#50d6d0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + Math.sin(i) * 20);
    ctx.stroke();
  }
  ctx.restore();

  const baseX = w * 0.68;
  const baseY = h * 0.46;
  const scale = Math.min(w, h) / 680;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.scale(scale, scale);

  ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
  ctx.beginPath();
  ctx.ellipse(0, 165, 220, 44, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff7a18";
  roundRect(ctx, -112, -70, 224, 190, 34);
  ctx.fill();
  ctx.fillStyle = "#fff4df";
  roundRect(ctx, -72, -34, 144, 64, 22);
  ctx.fill();
  ctx.fillStyle = "#17110c";
  ctx.beginPath();
  ctx.arc(-36, -2, 11, 0, Math.PI * 2);
  ctx.arc(36, -2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#17110c";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-30, 52);
  ctx.quadraticCurveTo(0, 72, 34, 52);
  ctx.stroke();

  ctx.strokeStyle = "#fff4df";
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(-128, 20, 50, 1.2, 4.4);
  ctx.arc(128, 20, 50, -1.25, 1.95);
  ctx.stroke();

  ctx.fillStyle = "#50d6d0";
  roundRect(ctx, -190, 128, 120, 76, 20);
  ctx.fill();
  ctx.fillStyle = "#7be37b";
  roundRect(ctx, 78, 128, 120, 76, 20);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
  ctx.fillRect(0, 0, w, h);
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

elements.refreshButton.addEventListener("click", loadChallenge);
elements.copyButton.addEventListener("click", async () => {
  if (!latestData) return;
  await navigator.clipboard.writeText(JSON.stringify(latestData, null, 2));
  elements.copyButton.textContent = "Copied";
  window.setTimeout(() => {
    elements.copyButton.textContent = "Copy JSON";
  }, 1400);
});

window.addEventListener("resize", drawHero);
drawHero();
loadChallenge();
