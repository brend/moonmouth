import { Timer, World, type Entity } from "@waldrumpus/orb";

export const TAU = Math.PI * 2;
export const ORBIT = 202;
export const PULSE_RANGE = 144;
export const COLORS = {
  acid: "#eafa79",
  tooth: "#fff1ad",
  lilac: "#cba9ff",
  danger: "#ff568a",
  white: "#f3eaff",
};
export const SHIFTS = [
  { name: "Milk Teeth", target: 6, seconds: 38, attackInterval: 2.1, hint: "Steer into teeth or pull with Pulse." },
  { name: "Nerve Endings", target: 8, seconds: 36, attackInterval: 1.62, hint: "Mines drift along your orbit. Pulse to clear them." },
  { name: "Full Bite", target: 10, seconds: 34, attackInterval: 1.32, hint: "Watch for bursts and keep moving." },
];

export type SoundEvent = "launch" | "tooth" | "pulse" | "hit" | "attack" | "shift" | "win" | "lost";
export type Outcome = "won" | "wrecked" | "timeout";
export type Point = { x: number; y: number };

export function orbit(angle: number, radius = ORBIT): Point {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

function angleDelta(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class Position implements Point {
  constructor(public x: number, public y: number) {}
}

export class Tooth {
  age = 0;

  constructor(public angle: number, readonly drift: number, readonly seed: number) {}
}

export class Threat {
  age = 0;

  constructor(
    readonly kind: "shard" | "mine",
    public angle: number,
    readonly speed: number,
    readonly bend: number,
    readonly warning: number,
  ) {}
}

export class Particle {
  constructor(
    public x: number,
    public y: number,
    readonly vx: number,
    readonly vy: number,
    readonly duration: number,
    readonly color: string,
    readonly size: number,
    public life = duration,
  ) {}
}

export type Ripple = Point & { age: number; radius: number; color: string; duration: number };
export type Popup = Point & { age: number; text: string; color: string };
export type Pull = { from: Point; to: Point; age: number };

export class Flight {
  world = new World();
  angle = -0.5;
  velocity = 0;
  hull = 3;
  score = 0;
  teeth = 0;
  totalTeeth = 0;
  shift = 0;
  combo = 0;
  elapsed = 0;
  invulnerable = 0;
  shake = 0;
  moonReaction = 0;
  flash = 0;
  intermission = 0;
  outcome: Outcome | null = null;

  readonly pulseTimer = new Timer(2.7);
  readonly shiftTimer = new Timer(SHIFTS[0].seconds);
  readonly trail: Point[] = [];
  ripples: Ripple[] = [];
  particles: Particle[] = [];
  popups: Popup[] = [];
  pulls: Pull[] = [];

  private readonly attackTimer = new Timer(SHIFTS[0].attackInterval);
  private readonly toothTimer = new Timer(0.75);
  private comboTime = 0;
  private attackIndex = 0;
  private teethInOrbit = 0;
  private trailTime = 0;
  private initialGrace = 0;

  constructor(private readonly sound: (name: SoundEvent, value?: number) => void) {
    this.startShift();
    this.sound("launch");
  }

  get rules() { return SHIFTS[this.shift]; }

  private startShift() {
    this.world = new World();
    this.teeth = 0;
    this.teethInOrbit = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.attackIndex = 0;
    this.initialGrace = 1.6;
    this.pulseTimer.complete();
    this.shiftTimer.setInterval(this.rules.seconds);
    this.shiftTimer.reset();
    this.attackTimer.setInterval(this.rules.attackInterval);
    this.attackTimer.reset();
    this.toothTimer.reset();
    this.spawnTooth(this.angle + 0.52);
    this.spawnTooth(this.angle - 0.82);
    this.spawnTooth(this.angle + 1.28);
  }

  update(dt: number, turn: number, target: number | null) {
    this.elapsed += dt;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.moonReaction *= Math.exp(-dt * 4.5);
    this.shake *= Math.exp(-dt * 7.5);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (!this.comboTime) this.combo = 0;
    this.updateEffects(dt);
    if (this.outcome) return;

    const aim = target === null ? 0 : angleDelta(target, this.angle);
    const desiredVelocity = turn
      ? turn * 3.25
      : Math.max(-4.5, Math.min(4.5, aim * 13));
    this.velocity += (desiredVelocity - this.velocity) * (1 - Math.exp(-dt * 17));
    this.angle += this.velocity * dt;
    if (Math.abs(this.angle) > TAU) this.angle %= TAU;
    const player = orbit(this.angle);

    this.trailTime += dt;
    if (this.trailTime >= 1 / 60) {
      this.trailTime %= 1 / 60;
      this.trail.unshift(player);
      if (this.trail.length > 20) this.trail.pop();
    }

    if (this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) {
        this.intermission = 0;
        this.shift++;
        this.hull = Math.min(3, this.hull + 1);
        this.startShift();
      }
      return;
    }

    this.initialGrace = Math.max(0, this.initialGrace - dt);
    this.shiftTimer.advance(dt);
    this.pulseTimer.advance(dt);
    this.toothTimer.advance(dt);
    if (!this.initialGrace) this.attackTimer.advance(dt);

    if (this.toothTimer.isOver) {
      this.toothTimer.reset();
      if (this.teethInOrbit < 5) this.spawnTooth();
    }
    if (this.attackTimer.isOver) {
      this.attackTimer.reset();
      this.attack();
    }

    const remove: Entity[] = [];
    this.world.each([Position, Tooth], (entity, position, tooth) => {
      tooth.age += dt;
      tooth.angle += tooth.drift * dt;
      const point = orbit(tooth.angle, ORBIT + 7 * Math.sin(tooth.age * 3 + tooth.seed));
      position.x = point.x;
      position.y = point.y;

      if (tooth.age > 13) {
        this.teethInOrbit--;
        remove.push(entity);
      } else if (this.teeth < this.rules.target && tooth.age > 0.12 && distance(position, player) < 24) {
        this.collect(position);
        remove.push(entity);
      }
    });
    this.world.each([Position, Threat], (entity, position, threat) => {
      threat.age += dt;
      const travel = Math.max(0, threat.age - threat.warning);
      if (threat.kind === "mine") {
        threat.angle += threat.speed * dt;
        const point = orbit(threat.angle, ORBIT + Math.sin(travel * 4) * 5);
        position.x = point.x;
        position.y = point.y;
      } else {
        threat.angle += threat.bend * dt;
        const point = orbit(threat.angle, 100 + travel * threat.speed);
        position.x = point.x;
        position.y = point.y;
      }

      if (travel > (threat.kind === "mine" ? 5 : 3.2)) {
        remove.push(entity);
      } else if (this.teeth < this.rules.target && !this.invulnerable && travel > 0 && distance(position, player) < 26) {
        this.damage(position);
        remove.push(entity);
      }
    });
    for (const entity of remove) this.world.destroy(entity);

    if (this.teeth >= this.rules.target) this.clearShift();
    else if (!this.hull) this.finish("wrecked");
    else if (this.shiftTimer.isOver) this.finish("timeout");
  }

  pulse() {
    if (!this.pulseTimer.isOver || this.intermission || this.outcome) return;
    const player = orbit(this.angle);
    this.pulseTimer.reset();
    this.sound("pulse");
    this.shake = Math.max(this.shake, 4);
    this.ripples.push({ ...player, age: 0, radius: PULSE_RANGE, color: COLORS.acid, duration: 0.46 });
    this.ripples.push({ ...player, age: -0.07, radius: PULSE_RANGE * 0.8, color: COLORS.lilac, duration: 0.43 });
    this.burst(player, COLORS.lilac, 18, 205);

    const remove: Entity[] = [];
    this.world.each([Position, Tooth], (entity, position) => {
      if (this.teeth >= this.rules.target || distance(position, player) > PULSE_RANGE) return;
      this.pulls.push({ from: { ...position }, to: player, age: 0 });
      this.collect(position);
      remove.push(entity);
    });
    this.world.each([Position, Threat], (entity, position) => {
      if (distance(position, player) > PULSE_RANGE) return;
      this.score += 25;
      this.burst(position, COLORS.danger, 9, 95);
      remove.push(entity);
    });
    for (const entity of remove) this.world.destroy(entity);
    if (this.teeth >= this.rules.target) this.clearShift();
  }

  private spawnTooth(angle = this.angle + (0.68 + Math.random() * 2.3) * (Math.random() < 0.5 ? -1 : 1)) {
    const { x, y } = orbit(angle);
    const drift = (0.16 + Math.random() * 0.28) * (Math.random() < 0.5 ? -1 : 1);
    this.world.create(new Position(x, y), new Tooth(angle, drift, Math.random() * TAU));
    this.teethInOrbit++;
  }

  private attack() {
    const index = this.attackIndex++;
    const target = this.angle + this.velocity * 0.27 + (Math.random() - 0.5) * 0.27;
    if (this.shift > 0 && index % 3 === 1) {
      const direction = index % 2 ? -1 : 1;
      const angle = target - direction * 0.72;
      const { x, y } = orbit(angle);
      this.world.create(new Position(x, y), new Threat("mine", angle, direction * (0.44 + this.shift * 0.18), 0, 0.62));
    } else {
      const spread = this.shift === 0 ? [0] : this.shift === 1 ? [-0.18, 0.18] : [-0.33, 0, 0.33];
      for (const offset of spread) {
        const angle = target + offset;
        const { x, y } = orbit(angle, 100);
        const bend = this.shift === 2 ? (index % 2 ? 0.28 : -0.28) : 0;
        this.world.create(new Position(x, y), new Threat("shard", angle, 130 + 24 * this.shift, bend, 0.64 - this.shift * 0.06));
      }
    }
    this.moonReaction = 1;
    this.sound("attack");
  }

  private collect(position: Point) {
    this.teeth++;
    this.teethInOrbit--;
    this.totalTeeth++;
    this.combo = Math.min(5, this.combo + 1);
    this.comboTime = 3;
    const points = 100 * this.combo;
    this.score += points;
    this.moonReaction = Math.max(this.moonReaction, 0.42);
    this.sound("tooth", this.combo);
    this.burst(position, COLORS.tooth, 13, 120);
    this.burst(position, COLORS.acid, 6, 75);
    this.ripples.push({ ...position, age: 0, radius: 34, color: COLORS.acid, duration: 0.31 });
    this.popups.push({ ...position, text: this.combo > 1 ? `+${points}  ×${this.combo}` : `+${points}`, color: COLORS.tooth, age: 0 });
  }

  private damage(position: Point) {
    this.hull--;
    this.invulnerable = 1.4;
    this.combo = 0;
    this.comboTime = 0;
    this.shake = 12;
    this.flash = 1;
    this.sound("hit");
    this.burst(position, COLORS.danger, 26, 175);
    this.popups.push({ ...position, text: "HULL HIT", color: COLORS.danger, age: 0 });
  }

  private clearShift() {
    this.score += Math.ceil(this.shiftTimer.remaining) * 20;
    this.ripples.push({ x: 0, y: 0, age: 0, radius: 290, color: COLORS.acid, duration: 1 });
    this.burst(orbit(this.angle), COLORS.acid, 48, 235);
    this.moonReaction = 0.9;
    this.flash = 0.55;
    if (this.shift === SHIFTS.length - 1) {
      this.finish("won");
    } else {
      this.sound("shift");
      this.intermission = 1.55;
      this.world = new World();
    }
  }

  private finish(outcome: Outcome) {
    this.outcome = outcome;
    this.sound(outcome === "won" ? "win" : "lost");
  }

  private burst(position: Point, color: string, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const direction = orbit(Math.random() * TAU, (0.18 + Math.random() * 0.82) * speed);
      this.particles.push(new Particle(position.x, position.y, direction.x, direction.y, 0.27 + Math.random() * 0.55, color, 1 + Math.random() * 3.5));
    }
  }

  private updateEffects(dt: number) {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    for (const ring of this.ripples) ring.age += dt;
    for (const popup of this.popups) popup.age += dt;
    for (const pull of this.pulls) pull.age += dt;
    this.particles = this.particles.filter(particle => particle.life > 0);
    this.ripples = this.ripples.filter(ring => ring.age < ring.duration);
    this.popups = this.popups.filter(popup => popup.age < 0.85);
    this.pulls = this.pulls.filter(pull => pull.age < 0.34);
  }
}
