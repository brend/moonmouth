import { Sprite, type Scene } from "@waldrumpus/orb";
import { COLORS, Flight, ORBIT, Position, TAU, Threat, Tooth, orbit, type Point } from "./Flight";
import { Soundtrack } from "./Soundtrack";
import moonUrl from "./assets/moonmouth.webp";

const MONO = '"Space Mono", ui-monospace, Menlo, monospace';

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
}

function line(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function flare(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.2, y - size * 0.2);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x + size * 0.2, y + size * 0.2);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.2, y + size * 0.2);
  ctx.lineTo(x - size, y);
  ctx.lineTo(x - size * 0.2, y - size * 0.2);
  ctx.fill();
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
}

function canvasLayer(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export class GameScene implements Scene {
  flight: Flight | null = null;
  paused = false;
  turn = 0;
  private target: number | null = null;
  private elapsed = 0;
  private portrait = false;
  private arenaScale = 1;
  private readonly moon = new Sprite(moonUrl);
  private readonly titleBackground: HTMLCanvasElement;
  private readonly arenaBackground: HTMLCanvasElement;
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(
    readonly width: number,
    readonly height: number,
    readonly audio: Soundtrack,
  ) {
    this.titleBackground = this.buildBackground(true);
    this.arenaBackground = this.buildBackground(false);
  }

  get center(): Point { return { x: this.width / 2, y: this.height * (this.portrait ? 0.49 : 0.533) }; }

  setLayout(portrait: boolean, visibleWidth: number) {
    this.portrait = portrait;
    this.arenaScale = portrait ? Math.min(1, visibleWidth / 500) : 1;
  }

  start() {
    this.resetInput();
    this.paused = false;
    this.flight = new Flight((name, value) => this.audio.play(name, value));
  }

  showTitle() {
    this.resetInput();
    this.paused = false;
    this.flight = null;
  }

  resetInput() {
    this.target = null;
    this.turn = 0;
  }

  clearPointer() {
    this.target = null;
  }

  onPointerDown(x: number, y: number) {
    if (!this.flight || this.paused || this.flight.outcome) return;
    const center = this.center;
    if (Math.hypot(x - center.x, y - center.y) > 15) this.target = Math.atan2(y - center.y, x - center.x);
  }

  pulse() {
    if (!this.paused) this.flight?.pulse();
  }

  update(dt: number) {
    if (this.paused) return;
    this.elapsed += dt;
    this.flight?.update(dt, this.turn, this.target);
    if (this.flight && !this.flight.outcome) this.audio.update(dt, this.flight.shift, this.flight.combo);
  }

  render(ctx: CanvasRenderingContext2D) {
    ctx.imageSmoothingEnabled = true;
    const flight = this.flight;
    if (!flight) {
      ctx.drawImage(this.titleBackground, 0, 0);
      this.drawTitle(ctx);
      return;
    }

    ctx.drawImage(this.arenaBackground, 0, 0);
    const center = this.center;
    const shake = this.reducedMotion.matches ? 0 : flight.shake;
    ctx.save();
    ctx.translate(center.x + Math.sin(this.elapsed * 92) * shake, center.y + Math.cos(this.elapsed * 68) * shake * 0.55);
    ctx.scale(this.arenaScale, this.arenaScale);
    this.drawArena(ctx, flight);
    ctx.restore();

    if (flight.flash > 0 && !this.reducedMotion.matches) {
      ctx.globalAlpha = flight.flash * 0.1;
      ctx.fillStyle = flight.invulnerable ? COLORS.danger : COLORS.acid;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private buildBackground(title: boolean) {
    const { width, height } = this;
    const layer = canvasLayer(width, height);
    const ctx = layer.getContext("2d")!;
    const x = width * (title ? 0.69 : 0.5);
    const y = height * 0.53;
    ctx.fillStyle = "#100c1b";
    ctx.fillRect(0, 0, width, height);

    const haze = ctx.createRadialGradient(x, y, 30, x, y, width * 0.51);
    haze.addColorStop(0, title ? "#482565" : "#311740");
    haze.addColorStop(0.41, title ? "#28183f" : "#211630");
    haze.addColorStop(1, "#110c1b");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = title ? "#ad87f213" : "#b68ff41b";
    ctx.lineWidth = 1;
    for (let x = 0.5; x < width; x += 38) line(ctx, x, 0, x, height);
    for (let y = 0.5; y < height; y += 38) line(ctx, 0, y, width, y);

    const random = randomGenerator(19);
    for (let i = 0; i < 330; i++) {
      const x = random() * width;
      const y = random() * height;
      const size = 0.55 + random() ** 3 * 2.3;
      ctx.fillStyle = i % 9 === 0 ? "#ddd1ff" : "#a681f6";
      ctx.globalAlpha = 0.12 + random() * 0.59;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
    return layer;
  }

  private drawTitle(ctx: CanvasRenderingContext2D) {
    const x = this.width * (this.portrait ? 0.5 : 0.692);
    const y = this.height * (this.portrait ? 0.544 : 0.506);
    const scale = this.portrait ? this.arenaScale * 0.79 : 1;
    const time = this.reducedMotion.matches ? 0 : this.elapsed;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const glow = ctx.createRadialGradient(0, 0, 50, 0, 0, 375);
    glow.addColorStop(0, "#9e5cff55");
    glow.addColorStop(0.58, "#a35be02a");
    glow.addColorStop(1, "#6937c000");
    ctx.fillStyle = glow;
    ctx.fillRect(-375, -375, 750, 750);

    ctx.strokeStyle = "#b992ff54";
    ctx.lineWidth = 1;
    circle(ctx, 0, 0, 271);
    ctx.stroke();
    ctx.strokeStyle = "#af85fd32";
    circle(ctx, 0, 0, 295);
    ctx.setLineDash([3, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 72; i++) {
      const start = orbit(i / 72 * TAU, i % 6 === 0 ? 273 : 280);
      const end = orbit(i / 72 * TAU, 285);
      ctx.strokeStyle = i % 6 === 0 ? "#ac8cd16d" : "#ac8cd13a";
      line(ctx, start.x, start.y, end.x, end.y);
    }

    ctx.save();
    ctx.rotate(-0.38);
    ctx.strokeStyle = "#bf9af77d";
    ctx.beginPath();
    ctx.ellipse(0, 0, 372, 105, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#b894f742";
    ctx.beginPath();
    ctx.ellipse(0, 0, 352, 89, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#a889e5";
    for (const [sx, sy, size] of [[-243, -179, 7], [241, -205, 12], [283, 115, 8], [-244, 164, 11], [161, 260, 5], [310, -121, 5], [-89, -258, 4]]) {
      flare(ctx, sx, sy, size);
    }
    ctx.save();
    ctx.rotate(Math.sin(time * 0.53) * 0.033);
    this.drawMoon(ctx, 219 + Math.sin(time * 1.25) * 3.2, 0, 1);
    ctx.restore();

    ctx.save();
    ctx.rotate(-0.38);
    ctx.strokeStyle = "#e1beffbf";
    ctx.beginPath();
    ctx.ellipse(0, 0, 372, 105, 0, 0.13, Math.PI - 0.14);
    ctx.stroke();
    ctx.strokeStyle = "#c091f85b";
    ctx.beginPath();
    ctx.ellipse(0, 0, 352, 89, 0, 0.18, Math.PI - 0.13);
    ctx.stroke();
    const angle = time * 0.35 + 0.36;
    const dot = { x: 372 * Math.cos(angle), y: 105 * Math.sin(angle) };
    ctx.shadowColor = COLORS.acid;
    ctx.shadowBlur = 16;
    ctx.fillStyle = COLORS.acid;
    diamond(ctx, dot.x, dot.y, 5.5);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = COLORS.acid;
    flare(ctx, 235, -169, 7);
    flare(ctx, -267, 118, 6);
    ctx.restore();
  }

  private drawMoon(ctx: CanvasRenderingContext2D, radius: number, reaction: number, opacity: number) {
    ctx.save();
    ctx.globalAlpha *= opacity;
    const glow = ctx.createRadialGradient(0, 0, radius * 0.66, 0, 0, radius * 1.39);
    glow.addColorStop(0, "#c378ff50");
    glow.addColorStop(0.45, reaction > 0.65 ? "#fe5c9b54" : "#935af23e");
    glow.addColorStop(1, "#935af200");
    ctx.fillStyle = glow;
    circle(ctx, 0, 0, radius * 1.4);
    ctx.fill();
    if (this.moon.ready) {
      const size = radius * 2 / this.moon.width;
      ctx.scale(size * (1 + reaction * 0.075), size * (1 - reaction * 0.058));
      this.moon.render(ctx, -this.moon.width / 2, -this.moon.height / 2);
    }
    ctx.restore();
  }

  private drawArena(ctx: CanvasRenderingContext2D, flight: Flight) {
    const time = this.reducedMotion.matches ? 0 : this.elapsed;
    ctx.strokeStyle = "#a27bde32";
    ctx.lineWidth = 1;
    for (const radius of [138, 165, 234, 262]) {
      circle(ctx, 0, 0, radius);
      ctx.stroke();
    }
    ctx.strokeStyle = "#c4a9ff9c";
    ctx.lineWidth = 1.6;
    circle(ctx, 0, 0, ORBIT);
    ctx.stroke();
    ctx.strokeStyle = "#986bc85e";
    ctx.lineWidth = 1;
    for (let i = 0; i < 48; i++) {
      const angle = i * TAU / 48;
      const start = orbit(angle, 239);
      const end = orbit(angle, i % 6 === 0 ? 253 : 244);
      line(ctx, start.x, start.y, end.x, end.y);
    }
    ctx.strokeStyle = "#bb97f76a";
    ctx.setLineDash([9, 17, 2, 15]);
    ctx.lineDashOffset = time * 18;
    circle(ctx, 0, 0, 226);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!this.portrait) {
      this.drawArenaLegend(ctx, flight);
    }
    ctx.save();
    ctx.rotate(Math.sin(time * 1.25) * 0.048 + flight.moonReaction * 0.08);
    this.drawMoon(ctx, 111 + 2.5 * Math.sin(time * 2), flight.moonReaction, 0.94);
    ctx.restore();

    flight.world.each([Position, Threat], (_entity, position, threat) => this.drawThreat(ctx, position, threat));
    flight.world.each([Position, Tooth], (_entity, position, tooth) => this.drawTooth(ctx, position, tooth));

    for (const ring of flight.ripples) {
      if (ring.age < 0) continue;
      const progress = ring.age / ring.duration;
      ctx.globalAlpha = (1 - progress) * 0.78;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2.6 * (1 - progress) + 0.6;
      circle(ctx, ring.x, ring.y, 8 + (ring.radius - 8) * (1 - (1 - progress) ** 2));
      ctx.stroke();
    }

    for (const particle of flight.particles) {
      ctx.globalAlpha = Math.min(1, particle.life / particle.duration * 1.6);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    for (const pull of flight.pulls) {
      const { from, to } = pull;
      const t = Math.min(1, pull.age / 0.25);
      const start = Math.max(0, t * t - 0.38);
      const x = from.x + (to.x - from.x) * t * t;
      const y = from.y + (to.y - from.y) * t * t;
      ctx.globalAlpha = Math.min(1, (0.34 - pull.age) * 11);
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.tooth;
      line(ctx, from.x + (to.x - from.x) * start, from.y + (to.y - from.y) * start, x, y);
      ctx.fillStyle = COLORS.tooth;
      flare(ctx, x, y, 6);
    }
    ctx.globalAlpha = 1;

    this.drawShip(ctx, flight);

    ctx.font = `700 14px ${MONO}`;
    ctx.textAlign = "center";
    for (const popup of flight.popups) {
      ctx.globalAlpha = Math.min(1, (0.85 - popup.age) * 3.5);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#1d1026";
      ctx.fillStyle = popup.color;
      const y = popup.y - 28 - 32 * popup.age;
      ctx.strokeText(popup.text, popup.x, y);
      ctx.fillText(popup.text, popup.x, y);
    }
    ctx.globalAlpha = 1;
  }

  private drawArenaLegend(ctx: CanvasRenderingContext2D, flight: Flight) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#9786b1";
    ctx.font = `11px ${MONO}`;
    ctx.fillText("CHAIN MULTIPLIER", -535, 139);
    ctx.fillText("RECOVERY QUOTA", 337, -179);
    ctx.fillStyle = "#dabffc";
    ctx.font = `16px ${MONO}`;
    ctx.fillText(flight.rules.name.toUpperCase(), 337, -155);
    ctx.fillStyle = flight.combo > 1 ? COLORS.acid : "#d6c7eb";
    ctx.font = `26px ${MONO}`;
    ctx.fillText(`×${Math.max(1, flight.combo)}`, -535, 168);
    ctx.strokeStyle = "#a583d84f";
    line(ctx, -535, 185, -429, 185);
    line(ctx, 337, -137, 534, -137);
    ctx.fillStyle = COLORS.acid;
    for (let i = 0; i < flight.rules.target; i++) {
      ctx.globalAlpha = i < flight.teeth ? 1 : 0.22;
      diamond(ctx, 342 + i * 15, -119, 4);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawTooth(ctx: CanvasRenderingContext2D, position: Point, tooth: Tooth) {
    const blink = tooth.age > 11 ? (Math.sin(tooth.age * 12) * 0.23 + 0.72) : 1;
    ctx.save();
    ctx.translate(position.x, position.y);
    ctx.rotate(Math.sin(tooth.age * 2 + tooth.seed) * 0.45 + tooth.angle + Math.PI / 2);
    ctx.globalAlpha = Math.min(1, tooth.age * 6) * blink;
    ctx.strokeStyle = "#fcee9e73";
    ctx.setLineDash([3, 4]);
    circle(ctx, 0, 0, 17 + Math.sin(tooth.age * 3) * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowColor = COLORS.tooth;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.tooth;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.bezierCurveTo(-6, -13, -1, -9, 0, -9);
    ctx.bezierCurveTo(6, -13, 10, -9, 8, -3);
    ctx.lineTo(3, 10);
    ctx.quadraticCurveTo(2, 12, 1, 8);
    ctx.lineTo(0, 4);
    ctx.quadraticCurveTo(-1, 0, -2, 5);
    ctx.lineTo(-4, 9);
    ctx.quadraticCurveTo(-5, 11, -6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#d2ac62";
    line(ctx, -5, -5, 4, -5);
    ctx.restore();
  }

  private drawThreat(ctx: CanvasRenderingContext2D, position: Point, threat: Threat) {
    ctx.save();
    const warning = threat.age <= threat.warning;
    if (warning) {
      const target = orbit(threat.angle);
      const progress = threat.age / threat.warning;
      ctx.strokeStyle = COLORS.danger;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.32 + progress * 0.58;
      ctx.setLineDash([5, 7]);
      if (threat.kind === "shard") line(ctx, position.x, position.y, target.x, target.y);
      circle(ctx, target.x, target.y, 26 - 10 * progress);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.translate(position.x, position.y);
    ctx.rotate(threat.angle + threat.age * (threat.kind === "mine" ? 2.6 : 4.85));
    ctx.globalAlpha = warning ? 0.58 : 1;
    ctx.fillStyle = COLORS.danger;
    ctx.shadowColor = COLORS.danger;
    ctx.shadowBlur = 15;
    if (threat.kind === "mine") {
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        diamond(ctx, 0, 8, 6);
        ctx.fill();
      }
      ctx.fillStyle = "#39142e";
      circle(ctx, 0, 0, 8.5);
      ctx.fill();
      ctx.strokeStyle = "#ff95bd";
      ctx.stroke();
      ctx.fillStyle = "#ffb2d0";
      diamond(ctx, 0, 0, 4);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 1);
      ctx.lineTo(3, 9);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffc1d5";
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(4, 2);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawShip(ctx: CanvasRenderingContext2D, flight: Flight) {
    const { x, y } = orbit(flight.angle);
    const moving = Math.abs(flight.velocity);
    for (let i = 1; i < flight.trail.length; i++) {
      const current = flight.trail[i];
      const previous = flight.trail[i - 1];
      const strength = (1 - i / flight.trail.length) * Math.min(1, moving * 0.65);
      ctx.globalAlpha = strength * 0.72;
      ctx.lineWidth = 1 + strength * 7;
      ctx.strokeStyle = i > 9 ? COLORS.lilac : COLORS.acid;
      line(ctx, previous.x, previous.y, current.x, current.y);
    }

    ctx.save();
    const blink = flight.invulnerable > 0 && Math.sin(flight.invulnerable * 30) > 0;
    ctx.globalAlpha = blink ? 0.42 : 1;
    ctx.translate(x, y);
    const facing = flight.velocity < -0.12 ? -1 : 1;
    ctx.rotate(flight.angle + facing * Math.PI / 2);
    ctx.strokeStyle = flight.pulseTimer.isOver ? COLORS.acid : "#a18ac8";
    ctx.lineWidth = 1;
    circle(ctx, 0, 0, 22);
    ctx.stroke();
    ctx.fillStyle = COLORS.acid;
    ctx.shadowColor = COLORS.acid;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-7, -9);
    ctx.lineTo(-10, -6);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 6);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#32321b";
    diamond(ctx, 1, 0, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.white;
    circle(ctx, -13 - moving, 0, 2.2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
