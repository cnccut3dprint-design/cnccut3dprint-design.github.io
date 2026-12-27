// Тренер: что сказать и когда. Без камеры и без звука — на входе повторы, пульс и время, на выходе фразы.
export const NAMES = { squat: 'Приседания', bend: 'Наклоны', push: 'Отжимания' };
const ONE = { squat: 'одно', bend: 'один', push: 'одно' };
const word = (n, type) => n === 1 ? ONE[type] : String(n);
const pick = a => a[Math.floor(Math.random() * a.length)];

export const RULES = {
  nudge1: 2500, nudge2: 7000, giveUp: 13000,   // стоит посреди подхода: подогнать, ещё раз подогнать, закрыть подход
  doneAfter: 3000,                             // цель взята и тишина — подход закончен
  hrHold: 3000, hrBack: 30, hrStale: 7000      // пульс выше порога 3 секунды — стоп; вернулся на 30 ниже — можно
};

export class Coach {
  // cfg: { goals:{squat,bend,push}, rest: секунды, hrLimit }, say(text, важность), tick() — короткий звук
  constructor(cfg, say, tick = () => {}) {
    Object.assign(this, { cfg, say, tick, mode: 'seek', set: null, log: [], hr: null, hrAt: 0, hrMax: 0, highSince: 0, hintAt: 0, needSince: 0, need: '', nudges: 0, told: 0, movingSince: 0 });
  }

  frame(r, t) {
    this.t0 ??= t;
    if (r.calibrated && this.mode === 'seek') { this.mode = 'ready'; this.say('Вижу тебя. Начинай!', 2); }
    if (r.ev) this.rep(r.ev, t);
    this.movingSince = r.moving ? (this.movingSince || t) : 0;
    const moving = this.movingSince && t - this.movingSince < 6000;
    this.hint(r, t);
    if (this.hr && t - this.hrAt > RULES.hrStale) { this.hr = null; this.highSince = 0; this.say('Пояс замолчал.', 1); if (this.mode === 'over') { this.mode = 'rest'; this.restAt = t; this.told = 0; } }

    const s = this.set;
    if (this.mode === 'set' && s) {
      const idle = moving ? 0 : t - Math.max(s.last, this.lastMove || 0);
      if (moving) this.lastMove = t;
      const left = s.goal - s.n;
      if (left <= 0) { if (idle > RULES.doneAfter) this.endSet(t); }
      else if (idle > RULES.giveUp) this.endSet(t);
      else if (s.n > 1 && idle > RULES.nudge2 && this.nudges < 2) { this.nudges = 2; this.say(pick([`Давай, осталось ${word(left, s.type)}!`, `Работай! Ещё ${word(left, s.type)}.`, `Не стой, ещё ${word(left, s.type)}!`]), 1); }
      else if (s.n > 1 && idle > Math.min(5000, Math.max(RULES.nudge1, 0.75 * (s.last - s.start) / (s.n - 1))) && this.nudges < 1) { this.nudges = 1; this.say(`Ещё ${word(left, s.type)}, не филонь!`, 1); }
    } else if (this.mode === 'rest') {
      const left = this.cfg.rest * 1000 - (t - this.restAt);
      this.restLeft = Math.max(0, Math.ceil(left / 1000));
      if (left < 10500 && this.told < 1 && this.cfg.rest > 20) { this.told = 1; this.say('Десять секунд.', 1); }
      if (left <= 0 && this.told < 2) {
        const high = this.hr && this.hr > this.cfg.hrLimit - RULES.hrBack;
        if (!high) { this.told = 2; this.say('Отдохнул? Давай, следующий подход!', 1); }
        else if (!this.waitTold) { this.waitTold = true; this.say(`Пульс ещё ${this.hr}. Отдыхай дальше.`, 1); }
      }
      if (this.told === 2 && left < -20000) { this.told = 3; this.say('Не филонь, работай!', 1); }
      if (this.told === 3 && left < -50000) { this.told = 4; this.say('Жду тебя.', 1); }
    }
  }

  hint(r, t) {
    // подсказки, только когда нет подхода: посреди подхода молчим
    const need = this.mode === 'seek' ? (r.need || 'stand') : (this.mode === 'ready' ? r.need : '');
    if (need !== this.need) { this.need = need; this.needSince = t; }
    if (need && t - this.needSince > 3000 && t - this.hintAt > 9000) {
      this.hintAt = t;
      this.say({ nobody: 'Не вижу тебя. Встань перед телефоном.', legs: 'Не вижу ног. Отойди подальше или опусти камеру.', head: 'Не вижу головы. Отойди подальше или подними камеру.', far: 'Не влезаешь. Отойди подальше.', side: 'Встань посередине.', small: 'Далеко. Подойди ближе.', stand: 'Встань прямо и постой секунду.' }[need], 1);
    }
  }

  rep(type, t) {
    this.tick(); this.nudges = 0;
    if (this.mode === 'over') { if (t - (this.overSaid || 0) > 8000) { this.overSaid = t; this.say('Стоп! Пульс высокий. Отдыхай.', 3); } return; }
    if (this.mode === 'seek') this.mode = 'ready';
    let s = this.set;
    if (this.mode !== 'set' || !s) s = this.open(type, t);
    if (s.type !== type) {
      // одно чужое движение засчитываем в текущий подход, два подряд — значит, сменил упражнение
      s.odd = (s.odd || 0) + 1;
      if (s.odd >= 2 || s.n <= 1) {
        const keep = s.odd - 1; s.n -= keep;
        if (s.n > 1) this.close(t); else this.set = null;
        s = this.open(type, t); s.n = keep;
      }
    } else s.odd = 0;
    s.n++; s.last = t; const left = s.goal - s.n;
    const word1 = s.n === 1 ? ({ squat: 'Раз', bend: 'Раз', push: 'Раз' })[s.type] : String(s.n);
    if (left === 0) this.say(`${word1}! Есть! Отдыхай.`, 2);
    else if (left === 3 && s.goal >= 6) this.say(`${word1}. Ещё 3!`, 0);
    else if (left === -1) this.say(`${word1}, сверх плана!`, 0);
    else this.say(word1, 0);
  }

  open(type, t) { this.mode = 'set'; this.lastMove = 0; return this.set = { type, n: 0, goal: this.cfg.goals[type], start: t, last: t, hrMax: this.hr || 0 }; }
  close(t) { const s = this.set; this.log.push({ type: s.type, n: s.n, goal: s.goal, sec: Math.round((s.last - s.start) / 1000), hr: s.hrMax || null }); this.set = null; }

  endSet(t) {
    const s = this.set; this.nudges = 0;
    if (s.n < 2) { this.set = null; this.mode = 'ready'; return; }      // одно случайное движение — не подход
    this.close(t); this.mode = 'rest'; this.restAt = t; this.told = 0; this.waitTold = false; this.restLeft = this.cfg.rest;
    this.say(s.n >= s.goal ? `${NAMES[s.type]}: ${s.n}. Молодец. Отдых ${this.cfg.rest} секунд.` : `Подход закончен. ${NAMES[s.type]}: ${s.n} из ${s.goal}. Отдых ${this.cfg.rest} секунд.`, 1);
  }

  pulse(hr, t) {
    if (!(hr > 25 && hr < 240)) return;
    this.hr = hr; this.hrAt = t; this.hrMax = Math.max(this.hrMax, hr); if (this.set) this.set.hrMax = Math.max(this.set.hrMax, hr);
    this.highSince = hr >= this.cfg.hrLimit ? (this.highSince || t) : 0;
    if (this.mode !== 'over' && this.highSince && t - this.highSince >= RULES.hrHold) {
      if (this.set) { if (this.set.n > 1) this.close(t); else this.set = null; }
      this.mode = 'over'; this.overSaid = t; this.say(`Хватит! Пульс ${hr}, высокий. Отдыхаем.`, 3);
    } else if (this.mode === 'over' && hr <= this.cfg.hrLimit - RULES.hrBack) {
      this.mode = 'ready'; this.say(`Пульс ${hr}. Можно продолжать.`, 2);
    }
  }

  finish(t) { if (this.set) { if (this.set.n > 0) this.close(t); else this.set = null; } this.mode = 'done'; return this.log; }
}
