import { Engine, type Scene } from "@waldrumpus/orb";
import { GameScene } from "./GameScene";
import { SHIFTS, type Flight } from "./Flight";
import { Soundtrack } from "./Soundtrack";

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function saved(key: string) {
  try { return localStorage.getItem(`moonmouth-${key}`); } catch { return null; }
}

function save(key: string, value: string) {
  try { localStorage.setItem(`moonmouth-${key}`, value); } catch { /* Storage can be blocked. */ }
}

function setText(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

const width = 1200;
const height = 650;
const stage = element("stage");
const startButton = element<HTMLButtonElement>("start");
const soundButton = element<HTMLButtonElement>("sound");
const pauseButton = element<HTMLButtonElement>("pause");
const pulseButton = element<HTMLButtonElement>("touch-pulse");
const resultButton = element<HTMLButtonElement>("result-action");
const homeButton = element<HTMLButtonElement>("home");
const titleScreen = element("title-screen");
const hud = element("hud");
const results = element("results");
const gameMessage = element("game-message");
const messageLabel = element("game-message-label");
const messageTitle = element("game-message-title");
const bestScore = element("best-score");
const shiftReadout = element("shift");
const toothReadout = element("teeth");
const scoreReadout = element("score");
const hullReadout = element("hull");
const hullPips = [...hullReadout.children];
const timeReadout = element("time");
const statusLabel = element("status-label");
const pulseMeter = element("pulse-meter");
const pulseLevel = pulseMeter.firstElementChild as HTMLElement;
const touchControls = element("touch-controls");

const audio = new Soundtrack();
audio.muted = saved("muted") === "true";
const game = new GameScene(width, height, audio);
const scoreFormat = (value: number) => String(value).padStart(6, "0");
const twoDigits = (value: number) => String(value).padStart(2, "0");
let best = Number(saved("best")) || 0;
let mode: "title" | "flight" | "pause" | "result" = "title";
let endDelay = 0;

const scene: Scene = {
  update(dt) {
    game.update(dt);
    const flight = game.flight;
    if (mode !== "flight" || !flight) return;
    updateHud(flight);
    if (flight.outcome) {
      endDelay += dt;
      if (endDelay > 0.65) finish(flight);
    }
  },
  render: ctx => game.render(ctx),
  onPointerDown: (x, y) => game.onPointerDown(x, y),
};
const engine = new Engine(width, height, scene, false, "Moonmouth orbital playfield");
const canvas = engine.viewport;
canvas.tabIndex = -1;
canvas.setAttribute("aria-describedby", "flight-instructions");
const portrait = matchMedia("(max-width: 700px)");

function fit() {
  const visibleWidth = stage.clientWidth / canvas.getBoundingClientRect().width * width;
  game.setLayout(portrait.matches, visibleWidth);
}

new ResizeObserver(fit).observe(stage);
portrait.addEventListener("change", fit);

function changeMode(next: typeof mode) {
  mode = next;
  stage.dataset.mode = mode;
  titleScreen.hidden = mode !== "title";
  hud.hidden = mode === "title";
  hud.inert = mode === "pause" || mode === "result";
  touchControls.hidden = mode !== "flight";
  canvas.tabIndex = mode === "flight" ? 0 : -1;
  gameMessage.hidden = true;
  results.hidden = mode !== "pause" && mode !== "result";
  pulseMeter.hidden = mode !== "flight";
  setText(statusLabel, { title: "Awaiting launch", flight: "Pulse ready", pause: "Flight paused", result: "Shift ended" }[mode]);
}

function start() {
  audio.unlock();
  audio.newRun();
  clearInput();
  game.start();
  endDelay = 0;
  changeMode("flight");
  updateHud(game.flight!);
  canvas.focus({ preventScroll: true });
}

function title() {
  clearInput();
  game.showTitle();
  changeMode("title");
  startButton.focus({ preventScroll: true });
}

function pause() {
  if (mode !== "flight" || game.flight?.outcome) return;
  clearInput();
  game.paused = true;
  changeMode("pause");
  showCard("Deep Space Dental", "Shift paused", "The Moon can wait.", "Resume shift");
}

function resume() {
  audio.unlock();
  clearInput();
  game.paused = false;
  changeMode("flight");
  if (game.flight) updateHud(game.flight);
  canvas.focus({ preventScroll: true });
}

function showCard(label: string, title: string, copy: string, action: string) {
  setText(element("result-label").lastElementChild as HTMLElement, label);
  setText(element("result-title"), title);
  setText(element("result-copy"), copy);
  setText(resultButton, action);
  resultButton.focus({ preventScroll: true });
}

function finish(flight: Flight) {
  clearInput();
  game.paused = true;
  changeMode("result");
  const record = flight.score > best;
  if (record) {
    best = flight.score;
    save("best", String(best));
    setText(bestScore, scoreFormat(best));
  }

  const headline = flight.outcome === "won" ? "Bite restored" : flight.outcome === "wrecked" ? "Hull breach" : "Time expired";
  const label = record ? "New high score" : flight.outcome === "won" ? "Mission complete" : "Mission ended";
  const totalAvailable = SHIFTS.reduce((total, shift) => total + shift.target, 0);
  const summary = `${flight.totalTeeth}/${totalAvailable} teeth recovered · ${flight.score.toLocaleString()} points`;
  showCard(label, headline, summary, "Fly again");
}

function updateHud(flight: Flight) {
  setText(shiftReadout, `${twoDigits(flight.shift + 1)}/${twoDigits(SHIFTS.length)}`);
  setText(toothReadout, `${twoDigits(flight.teeth)}/${twoDigits(flight.rules.target)}`);
  setText(scoreReadout, scoreFormat(flight.score));
  hullReadout.setAttribute("aria-label", `${flight.hull} hull remaining`);
  hullPips.forEach((pip, i) => pip.toggleAttribute("data-lost", i >= flight.hull));
  const seconds = Math.max(0, Math.ceil(flight.shiftTimer.remaining));
  timeReadout.dataset.low = String(seconds <= 8);
  setText(timeReadout, twoDigits(seconds));

  const ready = flight.pulseTimer.isOver && !flight.intermission && !flight.outcome;
  if (pulseButton.disabled === ready) pulseButton.disabled = !ready;
  pulseLevel.style.transform = `scaleX(${1 - flight.pulseTimer.remainingFraction})`;
  setText(statusLabel, ready ? "Pulse ready" : "Pulse charging");

  const introduction = flight.shiftTimer.remaining > flight.rules.seconds - (flight.shift === 0 ? 5 : 3.5);
  gameMessage.hidden = (!(flight.intermission || introduction) || Boolean(flight.outcome));
  if (!gameMessage.hidden) {
    setText(messageLabel, flight.intermission ? "Quota filled" : flight.rules.name);
    setText(messageTitle, flight.intermission ? "Preparing the next shift…" : flight.rules.hint);
  }
}

function updateSoundToggle() {
  soundButton.setAttribute("aria-pressed", String(!audio.muted));
  setText(element("sound-caption"), audio.muted ? "Sound off" : "Sound on");
}

const keys = new Set<string>();
const touchTurn = new Map<number, number>();
const leftKeys = ["ArrowLeft", "KeyA"];
const rightKeys = ["ArrowRight", "KeyD"];

function steer() {
  const left = leftKeys.some(key => keys.has(key)) || [...touchTurn.values()].includes(-1);
  const right = rightKeys.some(key => keys.has(key)) || [...touchTurn.values()].includes(1);
  game.turn = Number(right) - Number(left);
}

function clearInput() {
  keys.clear();
  touchTurn.clear();
  game.resetInput();
}

window.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const code = event.code;
  if (code === "Escape" && !event.repeat) {
    if (mode === "pause") resume();
    else pause();
    return;
  }
  if (mode !== "flight") {
    if (code === "Enter" && !event.repeat && !(event.target instanceof HTMLElement && event.target.closest("button, a"))) {
      if (mode === "pause") resume();
      else start();
    }
    return;
  }
  if (leftKeys.includes(code) || rightKeys.includes(code)) {
    event.preventDefault();
    keys.add(code);
    game.clearPointer();
    steer();
  } else if (code === "Space" && !(event.target instanceof HTMLElement && event.target.closest("button, a"))) {
    event.preventDefault();
    if (!event.repeat) game.pulse();
  }
});

window.addEventListener("keyup", event => {
  if (keys.delete(event.code)) steer();
});
window.addEventListener("blur", () => {
  clearInput();
  pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});

function aim(event: PointerEvent) {
  const rect = canvas.getBoundingClientRect();
  game.onPointerDown((event.clientX - rect.left) * width / rect.width, (event.clientY - rect.top) * height / rect.height);
}

canvas.addEventListener("pointerdown", event => {
  if (mode !== "flight") return;
  if (event.pointerType !== "mouse") canvas.setPointerCapture(event.pointerId);
  aim(event);
});
canvas.addEventListener("pointermove", event => {
  if (event.pointerType === "mouse" || canvas.hasPointerCapture(event.pointerId)) aim(event);
});
canvas.addEventListener("pointerleave", () => game.clearPointer());
canvas.addEventListener("pointercancel", () => game.clearPointer());

for (const button of touchControls.querySelectorAll<HTMLButtonElement>("[data-turn]")) {
  button.addEventListener("pointerdown", event => {
    button.setPointerCapture(event.pointerId);
    touchTurn.set(event.pointerId, Number(button.dataset.turn));
    game.clearPointer();
    steer();
  });
  button.addEventListener("lostpointercapture", event => {
    touchTurn.delete(event.pointerId);
    steer();
  });
}

startButton.addEventListener("click", start);
pauseButton.addEventListener("click", pause);
pulseButton.addEventListener("click", () => game.pulse());
homeButton.addEventListener("click", title);
resultButton.addEventListener("click", () => mode === "pause" ? resume() : start());
soundButton.addEventListener("click", () => {
  audio.setMuted(!audio.muted);
  save("muted", String(audio.muted));
  updateSoundToggle();
});

setText(bestScore, scoreFormat(best));
updateSoundToggle();
fit();
engine.start();
