/**
 * Live Expandable Mini-Chart & 5-Bar Energy Conservation Chart (Ek • Ep • Es • Eth • E_total)
 * Pure Canvas 2D — ZERO roundRect() calls, Zero-Idle-GPU on-demand.
 */

import { evaluateWorkTimeline, evaluateVariableTimeline, sampleVariableForceCurve } from '../core/physics-work.js?v=3';
import { evaluateSpringInclineAt, sampleSpringInclineProfile } from '../core/physics-spring-incline.js?v=3';
import { evaluateCoasterAt, sampleCoasterLoopNormals } from '../core/physics-coaster.js?v=3';
import { evaluatePowerHoistAt, samplePowerCurves } from '../core/physics-power.js?v=3';
import { tokenizeCanvasMath, drawWeMathTokens } from '../core/math-render.js?v=3';

function prepCanvas(canvas) {
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return null;
  const dpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2);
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

function getColors(isDark) {
  return {
    bg: isDark ? 'rgba(9, 17, 34, 0.92)' : 'rgba(248, 250, 252, 0.98)',
    track: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(203, 213, 225, 0.55)',
    axis: isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.36)',
    text: isDark ? '#e2e8f0' : '#0f172a',
    muted: isDark ? '#94a3b8' : '#475569',
    ref: isDark ? 'rgba(248, 250, 252, 0.72)' : 'rgba(15, 23, 42, 0.62)',
    ek: isDark ? '#fbbf24' : '#d97706',
    ep: isDark ? '#34d399' : '#059669',
    es: isDark ? '#38bdf8' : '#0284c7',
    eth: isDark ? '#fb923c' : '#ea580c',
    etot: isDark ? '#a5b4fc' : '#4f46e5'
  };
}

export function computeEnergySnapshot(state = {}) {
  const mode = state.activeMode || 'mode1';

  if (mode === 'mode1' && state.mode1SubView === '1B') {
    const ev = evaluateVariableTimeline(state.varX ?? 4, {
      varProfile: state.varProfile || 'spring', distanceM: state.distanceM ?? 8,
      varPeakForceN: state.varPeakForceN ?? 80, massKg: state.massKg ?? 5, initialSpeedMs: state.initialSpeedMs ?? 0
    });
    const ref = Math.max(1, ev.eInputRef);
    return { title: 'อนุรักษ์พลังงาน: แรงแปรผัน F(x)', ek: ev.ekNow, ep: 0, es: ev.eSpringLeft, eth: 0, eTotal: ev.eTotalNow, ref };
  }

  if (mode === 'mode1') {
    const ev = evaluateWorkTimeline(state.workProgress ?? 0, {
      massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40,
      pullAngleDeg: state.pullAngleDeg ?? 30, muK: state.muK ?? 0.30,
      initialSpeedMs: state.initialSpeedMs ?? 0, distanceM: state.distanceM ?? 8
    });
    const ref = Math.max(1, ev.eInputRef);
    return { title: 'อนุรักษ์พลังงาน: งานแรงคงตัว', ek: ev.ekNow, ep: ev.epNow, es: 0, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref };
  }

  if (mode === 'mode2') {
    const ev = evaluateSpringInclineAt(state.simTime2 ?? 0, {
      massKg: state.massKg2 ?? 2, springK: state.springK ?? 300,
      springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20
    });
    return { title: 'อนุรักษ์พลังงาน: สปริง & พื้นเอียง', ek: ev.ekNow, ep: ev.epNow, es: ev.esNow, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref: Math.max(1, ev.eInputRef) };
  }

  if (mode === 'mode3') {
    const ev = evaluateCoasterAt(state.simTime3 ?? 0, {
      radiusM: state.coasterR ?? 2.0, hRatio: state.coasterHRatio ?? 2.5,
      massKg: state.coasterMassKg ?? 2.0, muK: state.coasterMuK ?? 0
    });
    return { title: 'อนุรักษ์พลังงาน: รางโค้ง & ห่วง', ek: ev.ekNow, ep: ev.epNow, es: 0, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref: Math.max(1, ev.eInputRef) };
  }

  const ev = evaluatePowerHoistAt(state.simTime4 ?? 0, {
    massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500,
    motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0
  });
  return { title: 'อนุรักษ์พลังงาน: มอเตอร์กว้าน', ek: ev.ekNow, ep: ev.epNow, es: 0, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref: Math.max(1, ev.eInputRef) };
}

/**
 * 5-bar live conservation chart: Ek • Ep • Es • Eth • E_total + dashed 100% ref line
 */
export function renderEnergyBarsOnCanvas(ctx, w, h, state, isDark = true) {
  const c = getColors(isDark);
  const snap = computeEnergySnapshot(state);

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const compact = w < 300 || h < 160;
  const padL = compact ? 10 : 16;
  const padR = compact ? 10 : 16;
  const padT = compact ? 22 : 28;
  const padB = compact ? 24 : 30;
  const plotW = Math.max(80, w - padL - padR);
  const plotH = Math.max(40, h - padT - padB);

  ctx.fillStyle = c.muted;
  ctx.font = `600 ${compact ? 10 : 11}px Sarabun, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(snap.title, padL, 5);

  const bars = [
    { label: 'Ek', val: snap.ek, color: c.ek },
    { label: 'Ep', val: snap.ep, color: c.ep },
    { label: 'Es', val: snap.es, color: c.es },
    { label: 'Eth', val: snap.eth, color: c.eth },
    { label: 'รวม', val: snap.eTotal, color: c.etot }
  ];

  const maxVal = Math.max(snap.ref, snap.eTotal) * 1.12;
  const slotW = plotW / bars.length;
  const barW = Math.max(14, slotW * 0.62);

  bars.forEach((b, i) => {
    const bx = padL + i * slotW + (slotW - barW) * 0.5;
    const bh = Math.max(0, Math.min(1, b.val / maxVal)) * plotH;
    ctx.fillStyle = c.track;
    ctx.fillRect(bx, padT, barW, plotH);
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, padT + plotH - bh, barW, bh);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (b.label === 'รวม') {
      ctx.fillStyle = c.text;
      ctx.font = `600 ${compact ? 9 : 10.5}px Sarabun, sans-serif`;
      ctx.fillText(b.label, bx + barW * 0.5, padT + plotH + 4);
    } else {
      drawWeMathTokens(ctx, tokenizeCanvasMath(b.label), bx + barW * 0.5, padT + plotH + 10, c.text, compact ? 9.5 : 11, '600', 'Sarabun, sans-serif', 'center', null);
    }

    if (!compact || b.val > snap.ref * 0.04) {
      const pct = Math.round((b.val / Math.max(1e-6, snap.ref)) * 100);
      ctx.fillStyle = b.color;
      ctx.font = `700 ${compact ? 8.5 : 10}px Sarabun, sans-serif`;
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${pct}%`, bx + barW * 0.5, Math.max(padT + 10, padT + plotH - bh - 2));
    }
  });

  // Dashed 100% reference line
  const refY = padT + plotH - (snap.ref / maxVal) * plotH;
  ctx.save();
  ctx.strokeStyle = c.ref;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padL, refY);
  ctx.lineTo(w - padR, refY);
  ctx.stroke();
  ctx.restore();
}

function renderMiniCurve(ctx, w, h, state, isDark) {
  const c = getColors(isDark);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 30, r: 10, t: 20, b: 20 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const drawFrame = (title) => {
    ctx.strokeStyle = c.axis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b); ctx.stroke();
    ctx.fillStyle = c.muted; ctx.font = '600 9.5px Sarabun, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(title, 8, 4);
  };

  const mode = state.activeMode || 'mode1';
  if (mode === 'mode1') {
    const curve = sampleVariableForceCurve({ varProfile: state.varProfile || 'spring', distanceM: state.distanceM ?? 8, varPeakForceN: state.varPeakForceN ?? 80 }, 48);
    drawFrame('กราฟแรง F(x)');
    const maxF = Math.max(20, curve.maxF, Math.abs(curve.minF)) * 1.15;
    const minF = curve.minF < 0 ? -maxF : 0;
    const span = maxF - minF;
    ctx.strokeStyle = c.eth; ctx.lineWidth = 2;
    ctx.beginPath();
    curve.points.forEach((p, i) => {
      const px = pad.l + (p.x / curve.L) * pw;
      const py = h - pad.b - ((p.f - minF) / span) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    return;
  }

  if (mode === 'mode2') {
    const prof = sampleSpringInclineProfile({ massKg: state.massKg2 ?? 2, springK: state.springK ?? 300, springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20 }, 40);
    drawFrame('พลังงานตามระยะ s');
    const eMax = Math.max(1, prof.e0 * 1.12);
    const drawLine = (k, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.beginPath();
      prof.points.forEach((p, i) => {
        const px = pad.l + (p.s / Math.max(0.5, prof.sEnd)) * pw;
        const py = h - pad.b - (p[k] / eMax) * ph;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };
    drawLine('es', c.es); drawLine('ep', c.ep); drawLine('ek', c.ek); drawLine('eth', c.eth);
    return;
  }

  if (mode === 'mode3') {
    const { points } = sampleCoasterLoopNormals({ radiusM: state.coasterR ?? 2, hRatio: state.coasterHRatio ?? 2.5, massKg: state.coasterMassKg ?? 2, muK: state.coasterMuK ?? 0 }, 48);
    drawFrame('แรงแนวฉาก N/mg');
    const minN = Math.min(-0.8, ...points.map((p) => p.nRatio)) * 1.1;
    const maxN = Math.max(5.5, ...points.map((p) => p.nRatio)) * 1.1;
    const y0 = h - pad.b - ((0 - minN) / (maxN - minN)) * ph;
    ctx.save(); ctx.strokeStyle = 'rgba(248,113,113,0.7)'; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(pad.l, y0); ctx.lineTo(w - pad.r, y0); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const px = pad.l + (p.deg / 360) * pw;
      const py = h - pad.b - ((p.nRatio - minN) / (maxN - minN)) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    return;
  }

  const { points, sol } = samplePowerCurves({ massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500, motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0 }, 40);
  drawFrame('ความเร็ว v(t) → vmax');
  const vMax = Math.max(0.5, sol.vMax * 1.2);
  ctx.strokeStyle = c.ep; ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((p, i) => {
    const px = pad.l + (p.t / Math.max(1, sol.tTotal)) * pw;
    const py = h - pad.b - (p.v / vMax) * ph;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
}

export function renderMiniChart(canvas, state, { view = 'bars', isDark = true } = {}) {
  const prep = prepCanvas(canvas);
  if (!prep) return;
  if (view === 'curve') renderMiniCurve(prep.ctx, prep.w, prep.h, state, isDark);
  else renderEnergyBarsOnCanvas(prep.ctx, prep.w, prep.h, state, isDark);
}
