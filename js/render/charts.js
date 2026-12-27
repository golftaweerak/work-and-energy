/**
 * Live Analytical Charts Panel (5 charts) for Work & Energy 3D Lab
 * Pure Canvas 2D — ZERO roundRect() calls.
 */

import { solveConstantWork } from '../core/physics-work.js?v=3';
import { sampleSpringInclineProfile } from '../core/physics-spring-incline.js?v=3';
import { sampleCoasterLoopNormals } from '../core/physics-coaster.js?v=3';
import { samplePowerCurves } from '../core/physics-power.js?v=3';
import { renderEnergyBarsOnCanvas } from './mini-chart.js?v=3';

function prep(id) {
  const canvas = document.getElementById(id);
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(r.width * dpr);
  const ph = Math.round(r.height * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: r.width, h: r.height };
}

function getPal(isDark) {
  return {
    bg: isDark ? 'rgba(9, 17, 34, 0.92)' : 'rgba(248, 250, 252, 0.98)',
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(51, 65, 85, 0.12)',
    axis: isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(51, 65, 85, 0.38)',
    text: isDark ? '#e2e8f0' : '#0f172a',
    muted: isDark ? '#94a3b8' : '#475569'
  };
}

function drawAxes(ctx, w, h, pad, pal, xLabel, yLabel) {
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = pal.axis;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();

  ctx.fillStyle = pal.muted;
  ctx.font = '600 10.5px Sarabun, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xLabel, pad.l + (w - pad.l - pad.r) * 0.5, h - 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(yLabel, 8, 6);
}

export function renderLiveCharts(state = {}, isDark = true) {
  const pal = getPal(isDark);

  // 1) 5-bar live energy conservation
  const p1 = prep('weChartConservation');
  if (p1) renderEnergyBarsOnCanvas(p1.ctx, p1.w, p1.h, state, isDark);

  // 2) W_net vs pulling angle θ
  const p2 = prep('weChartWorkAngle');
  if (p2) {
    const { ctx, w, h } = p2;
    const pad = { l: 48, r: 16, t: 24, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const pts = [];
    let maxW = 20;
    for (let deg = 0; deg <= 80; deg += 2) {
      const sol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: deg, muK: state.muK ?? 0.30, initialSpeedMs: 0, distanceM: state.distanceM ?? 8 });
      if (sol.wNet > maxW) maxW = sol.wNet;
      pts.push({ deg, w: Math.max(0, sol.wNet) });
    }
    const yMax = maxW * 1.16;
    drawAxes(ctx, w, h, pad, pal, 'มุมดึง θ (องศา)', 'Wnet (J)');
    ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = pad.l + (p.deg / 80) * pw;
      const y = h - pad.b - (p.w / yMax) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    const curSol = solveConstantWork({ massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40, pullAngleDeg: state.pullAngleDeg ?? 30, muK: state.muK ?? 0.30, initialSpeedMs: 0, distanceM: state.distanceM ?? 8 });
    const cx = pad.l + ((state.pullAngleDeg ?? 30) / 80) * pw;
    const cy = h - pad.b - (Math.max(0, curSol.wNet) / yMax) * ph;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  // 3) Spring-incline energy transformation vs s
  const p3 = prep('weChartSpringIncline');
  if (p3) {
    const { ctx, w, h } = p3;
    const pad = { l: 48, r: 16, t: 24, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const prof = sampleSpringInclineProfile({ massKg: state.massKg2 ?? 2, springK: state.springK ?? 300, springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20 }, 60);
    const eMax = Math.max(1, prof.e0 * 1.15);
    drawAxes(ctx, w, h, pad, pal, 'ระยะตามพื้นเอียง s (m)', 'พลังงาน E (J)');
    const drawLine = (key, color, dash = []) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash);
      ctx.beginPath();
      prof.points.forEach((p, i) => {
        const x = pad.l + (p.s / Math.max(0.5, prof.sEnd)) * pw;
        const y = h - pad.b - (p[key] / eMax) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.restore();
    };
    drawLine('eTotal', pal.axis, [4, 4]);
    drawLine('es', '#38bdf8');
    drawLine('ep', '#34d399');
    drawLine('ek', '#fbbf24');
    drawLine('eth', '#fb923c');
  }

  // 4) Coaster N(θ)/mg vs angle around loop
  const p4 = prep('weChartCoaster');
  if (p4) {
    const { ctx, w, h } = p4;
    const pad = { l: 48, r: 16, t: 24, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const cur = sampleCoasterLoopNormals({ radiusM: state.coasterR ?? 2, hRatio: state.coasterHRatio ?? 2.5, massKg: state.coasterMassKg ?? 2, muK: state.coasterMuK ?? 0 }, 72);
    const crit = sampleCoasterLoopNormals({ radiusM: state.coasterR ?? 2, hRatio: 2.5, massKg: state.coasterMassKg ?? 2, muK: 0 }, 72);
    const minN = Math.min(-1.2, ...cur.points.map((p) => p.nRatio)) * 1.1;
    const maxN = Math.max(6.5, ...cur.points.map((p) => p.nRatio)) * 1.1;
    const toY = (v) => h - pad.b - ((v - minN) / (maxN - minN)) * ph;
    drawAxes(ctx, w, h, pad, pal, 'มุมรอบห่วง θ (0°–360°)', 'N / mg');

    ctx.save(); ctx.strokeStyle = 'rgba(248,113,113,0.75)'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(pad.l, toY(0)); ctx.lineTo(w - pad.r, toY(0)); ctx.stroke(); ctx.restore();

    ctx.save(); ctx.strokeStyle = '#34d399'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
    ctx.beginPath();
    crit.points.forEach((p, i) => {
      const x = pad.l + (p.deg / 360) * pw;
      if (i === 0) ctx.moveTo(x, toY(p.nRatio)); else ctx.lineTo(x, toY(p.nRatio));
    });
    ctx.stroke(); ctx.restore();

    ctx.strokeStyle = isDark ? '#c084fc' : '#7c3aed'; ctx.lineWidth = 2.3;
    ctx.beginPath();
    cur.points.forEach((p, i) => {
      const x = pad.l + (p.deg / 360) * pw;
      if (i === 0) ctx.moveTo(x, toY(p.nRatio)); else ctx.lineTo(x, toY(p.nRatio));
    });
    ctx.stroke();
  }

  // 5) Power P(t) & terminal velocity v(t)
  const p5 = prep('weChartPower');
  if (p5) {
    const { ctx, w, h } = p5;
    const pad = { l: 48, r: 16, t: 24, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const { points, sol } = samplePowerCurves({ massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500, motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0 }, 64);
    const tMax = Math.max(1, sol.tTotal);
    const pMax = Math.max(100, sol.pInputMaxW * 1.15);
    const vMax = Math.max(0.5, sol.vMax * 1.2);
    drawAxes(ctx, w, h, pad, pal, `เวลา t (0–${tMax.toFixed(1)} s)`, 'P(t) / v(t)');

    ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.1;
    ctx.beginPath();
    points.forEach((pt, i) => {
      const x = pad.l + (pt.t / tMax) * pw;
      const y = h - pad.b - (pt.pOut / pMax) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.1;
    ctx.beginPath();
    points.forEach((pt, i) => {
      const x = pad.l + (pt.t / tMax) * pw;
      const y = h - pad.b - (pt.v / vMax) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}
