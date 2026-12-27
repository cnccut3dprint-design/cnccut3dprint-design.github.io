/* Нарисованный человек, который приседает. Нужен для проверки телефона без камеры:
   программа ищет суставы на этом рисунке, а страница меряет, за сколько секунд. */
(function (root) {
  'use strict';
  const R = Math.PI / 180, mix = (a, b, q) => a + (b - a) * q;
  const STOIT = { gol: 3, bed: 4, kor: 4, pl: 12, pr: 8 }, NIZ = { gol: 30, bed: 84, kor: 40, pl: 78, pr: 84 };

  function poza(q) { const o = {}; for (const k in STOIT) o[k] = mix(STOIT[k], NIZ[k], q); return o; }

  /* q: 0 — стоит, 1 — внизу; ruki: 1 — руки вверх. Рисует в прямоугольник w × h. */
  function risovat(g, w, h, q, ruki) {
    const m = h * 0.78 / 1.78, X = x => w * 0.47 + x * m, Y = y => h * 0.95 - y * m, o = poza(q); if (ruki) { o.pl = mix(o.pl, 172, ruki); o.pr = mix(o.pr, 164, ruki); }
    g.fillStyle = '#cfd6d3'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#9a8f80'; g.fillRect(0, h * 0.86, w, h * 0.14);
    g.fillStyle = 'rgba(40,35,30,.25)'; g.beginPath(); g.ellipse(X(0.02), Y(0.0), 0.3 * m, 0.035 * m, 0, 0, 7); g.fill();
    const t = (p, a, l) => [p[0] + l * Math.sin(a * R), p[1] + l * Math.cos(a * R)];
    const figura = (dx, temno) => {
      const sh = [dx, 0.07], kol = t(sh, o.gol, 0.43), taz = t(kol, -o.bed, 0.44), pl = t(taz, o.kor, 0.5);
      const lok = [pl[0] + 0.29 * Math.sin(o.pl * R), pl[1] - 0.29 * Math.cos(o.pl * R)], kist = [lok[0] + 0.27 * Math.sin((o.pr + 14) * R), lok[1] - 0.27 * Math.cos((o.pr + 14) * R)];
      return { sh, kol, taz, pl, lok, kist, temno };
    };
    const kapsula = (a, b, ra, rb, c) => {
      const ax = X(a[0]), ay = Y(a[1]), bx = X(b[0]), by = Y(b[1]), u = Math.atan2(by - ay, bx - ax); ra *= m; rb *= m;
      g.fillStyle = c; g.beginPath(); g.arc(ax, ay, ra, u + Math.PI / 2, u - Math.PI / 2); g.arc(bx, by, rb, u - Math.PI / 2, u + Math.PI / 2); g.closePath(); g.fill();
    };
    const noga = f => {
      const k = f.temno ? '#a9785a' : '#d09a76';
      kapsula(f.kol, f.sh, 0.055, 0.036, k);
      g.fillStyle = f.temno ? '#e4e4e4' : '#ffffff'; g.beginPath(); g.ellipse(X(f.sh[0] + 0.075), Y(0.035), 0.135 * m, 0.045 * m, 0, 0, 7); g.fill();
      g.fillStyle = '#c4452f'; g.fillRect(X(f.sh[0] - 0.05), Y(0.02), 0.25 * m, 0.018 * m);
      kapsula(f.taz, f.kol, 0.088, 0.058, k);
      const pol = [mix(f.taz[0], f.kol[0], 0.62), mix(f.taz[1], f.kol[1], 0.62)];
      kapsula(f.taz, pol, 0.105, 0.085, f.temno ? '#1d2b4a' : '#273962');
    };
    const ruka = f => {
      const k = f.temno ? '#a9785a' : '#d9a37e';
      kapsula(f.pl, f.lok, 0.05, 0.038, k); kapsula(f.lok, f.kist, 0.037, 0.026, k); kapsula(f.kist, [f.kist[0] + 0.05 * Math.sin((o.pr + 14) * R), f.kist[1] - 0.05 * Math.cos((o.pr + 14) * R)], 0.032, 0.022, k);
      kapsula(f.pl, [mix(f.pl[0], f.lok[0], 0.5), mix(f.pl[1], f.lok[1], 0.5)], 0.066, 0.058, f.temno ? '#8e3a2c' : '#c65643');
    };
    const d = figura(-0.05, true), b = figura(0.03, false);
    ruka(d); noga(d);
    kapsula(b.taz, b.pl, 0.098, 0.122, '#b84a38');
    noga(b);
    const sheja = t(b.pl, o.kor * 0.55, 0.12), gl = t(sheja, o.kor * 0.25, 0.115);
    kapsula(b.pl, sheja, 0.055, 0.05, '#c98f6b');
    g.fillStyle = '#d9a37e'; g.beginPath(); g.ellipse(X(gl[0] + 0.012), Y(gl[1]), 0.088 * m, 0.115 * m, o.kor * 0.2 * R, 0, 7); g.fill();
    g.beginPath(); g.moveTo(X(gl[0] + 0.088), Y(gl[1] + 0.02)); g.lineTo(X(gl[0] + 0.128), Y(gl[1] - 0.018)); g.lineTo(X(gl[0] + 0.088), Y(gl[1] - 0.03)); g.fill();
    g.fillStyle = '#4a4744'; g.beginPath(); g.ellipse(X(gl[0] - 0.022), Y(gl[1] + 0.035), 0.09 * m, 0.09 * m, 0, 2.6, 6.1); g.fill();
    g.beginPath(); g.ellipse(X(gl[0] - 0.05), Y(gl[1] + 0.02), 0.055 * m, 0.085 * m, 0, 0, 7); g.fill();
    g.fillStyle = '#c98f6b'; g.beginPath(); g.ellipse(X(gl[0] - 0.012), Y(gl[1] - 0.005), 0.018 * m, 0.028 * m, 0, 0, 7); g.fill();
    g.fillStyle = '#2b2522'; g.beginPath(); g.arc(X(gl[0] + 0.062), Y(gl[1] + 0.02), 0.009 * m, 0, 7); g.fill();
    g.fillRect(X(gl[0] + 0.045), Y(gl[1] + 0.045), 0.035 * m, 0.008 * m);
    g.fillStyle = '#9d4f42'; g.fillRect(X(gl[0] + 0.06), Y(gl[1] - 0.055), 0.03 * m, 0.008 * m);
    ruka(b);
  }
  root.Chelovek = { risovat };
})(self);
