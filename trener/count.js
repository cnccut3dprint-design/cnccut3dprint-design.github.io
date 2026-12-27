// Счёт повторов по точкам тела. Без камеры и без экрана: на входе точки, на выходе события.
// Как думает: всё меряется высотой плеч, таза, щиколоток и кистей в долях роста человека,
// поэтому работает и спереди, и сбоку, и ближе, и дальше.
//   leg — высота таза над щиколотками: стоя 1, в приседе 0,3–0,7
//   tor — высота плеч над тазом: стоя 1, в наклоне меньше 0,5
//   arm — высота плеч над кистями на полу: руки прямые 1, грудь у пола 0,3–0,6

const deg = 180 / Math.PI;
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const angle3 = (a, b, c) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return Math.acos(Math.max(-1, Math.min(1, d / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * deg;
};

export const SET = {
  stillMs: 700,        // сколько стоять смирно, чтобы снять мерку
  squatDown: 0.80, squatKnee: 150,
  bendDown: 0.58,
  up: 0.88, upTor: 0.85,
  pushDown: 0.78,
  minMs: 450, maxMs: 12000
};

export class Counter {
  constructor(opt = {}) { this.o = { ...SET, ...opt }; this.reset(); }

  reset() {
    this.L = 0; this.T = 0;            // мерка: длина ног и туловища стоя, в точках картинки
    this.state = 'seek';               // seek — ищу, stand — стоит, cycle — движение, floor — упор лёжа
    this.hist = []; this.cyc = null; this.floorSince = 0; this.hi = 0; this.ref = 0; this.push = null; this.f = null;
    this.info = {}; this.last3 = [];
  }

  // points: 33 точки в долях кадра, world: те же точки в метрах, w и h — размер кадра, t — время в мс
  // Возвращает { ev: null | 'squat' | 'bend' | 'push', state, visible, need }
  feed(points, world, w, h, t) {
    const o = this.o, out = { ev: null, state: this.state, visible: false, need: '' };
    if (!points) { out.need = 'nobody'; return out; }
    const vis = i => points[i].visibility ?? 1;
    const mid = (a, b) => {
      const p = vis(a) + .02, q = vis(b) + .02;
      return { x: (points[a].x * p + points[b].x * q) / (p + q) * w, y: (points[a].y * p + points[b].y * q) / (p + q) * h };
    };
    const S = mid(11, 12), H = mid(23, 24), A = mid(27, 28), W = mid(15, 16);
    const inside = i => points[i].y > -0.02 && points[i].y < 1.02 && points[i].x > -0.05 && points[i].x < 1.05;
    const best = (a, b) => Math.max(inside(a) ? vis(a) : 0, inside(b) ? vis(b) : 0);
    const legsOk = best(27, 28) > 0.35 && best(25, 26) > 0.35;
    const bodyOk = best(11, 12) > 0.4 && best(23, 24) > 0.35;
    const knee = Math.max(angle3(world[23], world[25], world[27]), angle3(world[24], world[26], world[28]));

    // сглаживание: примерно десятая доля секунды
    const now = { sx: S.x, sy: S.y, hx: H.x, hy: H.y, ax: A.x, ay: A.y, wx: W.x, wy: W.y, k: knee };
    this.last3 = [...(this.last3 || []), now].slice(-3);            // середина из трёх кадров убирает одиночные скачки
    const raw = {}; for (const k in now) raw[k] = median(this.last3.map(q => q[k]));
    const dt = this.f ? Math.min(400, t - this.f.t) : 0, a = this.f ? 1 - Math.exp(-dt / 70) : 1;
    const f = { t }; for (const k in raw) f[k] = this.f ? this.f[k] + (raw[k] - this.f[k]) * a : raw[k];
    this.f = f;

    const legPx = f.ay - f.hy, torPx = f.hy - f.sy, sh = Math.hypot(f.sx - f.hx, f.sy - f.hy);
    this.hist.push({ t, sy: f.sy, hy: f.hy, legPx, torPx, k: f.k });
    while (this.hist.length > 2 && t - this.hist[0].t > o.stillMs + 200) this.hist.shift();

    // стоит прямо и смирно — снимаем или уточняем мерку
    const upright = legPx > 0 && torPx > 0 && torPx > 0.85 * sh && f.k > 150 && legPx > 1.05 * torPx && legPx < 2.6 * torPx;
    this.uprightSince = upright && legsOk && bodyOk ? (this.uprightSince || t) : 0;
    const span = this.hist, long = this.uprightSince && t - this.uprightSince >= o.stillMs;
    let still = false;
    if (long) {
      const lo = Math.min(...span.map(p => p.sy)), hi = Math.max(...span.map(p => p.sy));
      still = hi - lo < 0.07 * (legPx + torPx);
    }
    out.visible = legsOk && bodyOk;
    if (!bodyOk) out.need = 'nobody'; else if (!legsOk) out.need = 'legs';

    if (still) {
      if (!this.L || this.state === 'seek' || this.state === 'cycle' || this.state === 'floor') {
        this.L = legPx; this.T = torPx; this.state = 'stand'; this.cyc = null; this.push = null; out.calibrated = true;
      } else { const g = Math.min(1, dt / 1500); this.L += (legPx - this.L) * g; this.T += (torPx - this.T) * g; }
    }

    // лёг в упор, а мерки стоя ещё нет: берём длину туловища
    const wide = Math.abs(f.sx - f.ax);
    if (!this.L && bodyOk && wide > 1.6 * Math.abs(f.sy - f.ay) && wide > 1.8 * sh) { this.T = sh; this.L = 1.69 * sh; }
    if (!this.L) { out.state = this.state; return out; }

    const leg = legPx / this.L, tor = torPx / this.T;
    this.info = { leg, tor, knee: f.k, arm: this.ref ? (f.wy - f.sy) / this.ref : 0 };

    // упор лёжа: тело вытянуто вдоль пола, кисти внизу
    const side = wide > 0.8 * this.L && tor < 0.75 && leg < 0.8 && f.wy > f.sy;
    const front = tor < 0.2 && leg < 0.72 && f.wy > f.ay + 0.02 * this.L && f.wy > f.sy;   // лицом к телефону
    const floorLike = bodyOk && (side || front);
    this.floorSince = floorLike ? (this.floorSince || t) : 0;
    if (this.state !== 'floor' && this.floorSince && t - this.floorSince > (side ? 350 : 800)) {
      this.state = 'floor'; this.cyc = null; this.push = null; this.hi = f.wy - f.sy; this.ref = Math.max(this.hi, 0.8 * this.T);
    }

    if (this.state === 'floor') {
      const armPx = f.wy - f.sy;
      if (tor > 0.85 && leg > 0.85 && !floorLike) { this.state = 'stand'; this.push = null; }
      else if (floorLike || this.push) {
        // ref — длина прямых рук; hi — верх последнего повтора, lo — низ. Повтор засчитан, когда поднялся на две трети
        if (armPx > this.ref) this.ref += (armPx - this.ref) * Math.min(1, dt / 400);
        else this.ref += (Math.max(armPx, 0.7 * this.ref) - this.ref) * Math.min(1, dt / 20000);
        if (!this.push) {
          this.hi = Math.max(this.hi, armPx);
          if (armPx < o.pushDown * this.hi) this.push = { t0: t, lo: armPx };
        } else {
          const p = this.push; p.lo = Math.min(p.lo, armPx);
          const drop = this.hi - p.lo;
          if (armPx > p.lo + 0.68 * drop && armPx > 0.62 * this.ref) {
            const ms = t - p.t0;
            if (ms >= 250 && ms <= o.maxMs && drop > 0.28 * this.ref) { out.ev = 'push'; this.last = { dl: 0, dt: drop / this.ref, k: 0, ms }; }
            this.push = null; this.hi = armPx;
          } else if (t - p.t0 > o.maxMs) { this.push = null; this.hi = armPx; }
        }
      }
      out.moving = !!this.push; out.deep = !!this.push && this.hi - this.push.lo > 0.28 * this.ref; out.state = this.state; return out;
    }

    if (this.state === 'seek') { if (leg > o.up && tor > o.upTor && legsOk) this.state = 'stand'; out.state = this.state; return out; }

    if (this.state === 'stand' && legsOk && bodyOk && (leg < o.up - 0.02 || tor < o.upTor - 0.05)) {
      this.state = 'cycle'; this.cyc = { t0: t, a: [] };
    }
    if (this.state === 'cycle') {
      if (!this.cyc) this.cyc = { t0: t, a: [] };
      const c = this.cyc, ms = t - c.t0;
      if (bodyOk) c.a.push({ leg: Math.max(0, leg), tor: Math.max(-0.6, tor), k: f.k, d: (1 - leg) * this.L + (1 - tor) * this.T });
      if (leg > o.up && tor > o.upTor && legsOk) {
        if (ms >= o.minMs && ms <= o.maxMs && c.a.length > 2) {
          // берём самую глубокую треть движения и смотрим, что опустилось: таз или плечи
          const deep = [...c.a].sort((x, y) => y.d - x.d).slice(0, Math.max(2, Math.ceil(c.a.length / 3)));
          const dl = 1 - median(deep.map(x => x.leg)), dt2 = 1 - median(deep.map(x => x.tor)), k = median(deep.map(x => x.k));
          if (dt2 > 1 - o.bendDown && dt2 > 1.5 * dl) out.ev = 'bend';
          else if (dl > 1 - o.squatDown && k < o.squatKnee) out.ev = 'squat';
          this.last = { dl, dt: dt2, k, ms };
        }
        this.state = 'stand'; this.cyc = null;
      } else if (ms > o.maxMs) { c.t0 = t - o.maxMs - 1; c.a.length = 0; }
    }
    out.moving = this.state === 'cycle'; out.deep = out.moving && (leg < o.squatDown || tor < o.bendDown); out.state = this.state;
    return out;
  }
}

// Пояс: разбор пакета пульса по стандарту Блютус (служба 180D, показатель 2A37)
export function parseHR(dv) {
  const fl = dv.getUint8(0); let i = 1, hr;
  if (fl & 1) { hr = dv.getUint16(i, true); i += 2; } else { hr = dv.getUint8(i); i += 1; }
  const contact = (fl & 4) ? !!(fl & 2) : null;
  if (fl & 8) i += 2;
  const rr = []; if (fl & 16) for (; i + 1 < dv.byteLength; i += 2) rr.push(dv.getUint16(i, true) * 1000 / 1024);
  return { hr, contact, rr };
}
