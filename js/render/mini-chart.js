/**
 * Live Expandable Mini-Chart & 5-Bar Energy Conservation Chart (Ek • Ep • Es • Eth • Eรวม)
 * Pure Canvas 2D — ZERO roundRect() calls, Zero-Idle-GPU on-demand.
 */

import { evaluateWorkTimeline, evaluateVariableTimeline, sampleVariableForceCurve } from '../core/physics-work.js?v=38';
import { evaluateSpringInclineAt, sampleSpringInclineProfile } from '../core/physics-spring-incline.js?v=38';
import { evaluateCoasterAt, sampleCoasterLoopNormals } from '../core/physics-coaster.js?v=38';
import { evaluatePowerHoistAt, samplePowerCurves } from '../core/physics-power.js?v=38';
import { tokenizeCanvasMath, drawWeMathTokens } from '../core/math-render.js?v=38';
import { prepChartCanvas } from '../../share/physics-charts-core.js?v=13';

function prepCanvas(canvas) {
  return prepChartCanvas(canvas, 40, 40);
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
    const profile = state.varProfile || 'spring';
    const ev = evaluateVariableTimeline(state.varX ?? 4, {
      varProfile: profile, distanceM: state.distanceM ?? 8,
      varPeakForceN: state.varPeakForceN ?? 80, massKg: state.massKg ?? 5, initialSpeedMs: state.initialSpeedMs ?? 0, g: state.g
    });
    const isSpring = profile === 'spring';
    const ref = Math.max(1, isSpring ? ev.eInputRef : Math.max(ev.ekNow, ev.eInputRef));
    return isSpring
      ? { title: 'อนุรักษ์พลังงาน: สปริงเชิงเส้น F(x)', isOpenSystem: false, ek: ev.ekNow, ep: 0, es: ev.eSpringLeft, eth: 0, eTotal: ev.eTotalNow, ref, showEs: true, showEp: false, showEth: false }
      : { title: 'งานของแรงแปรผัน → พลังงานจลน์ (ระบบเปิด)', isOpenSystem: true, ek: ev.ekNow, ep: 0, es: 0, eth: 0, eTotal: ev.ekNow, ref, showEs: false, showEp: false, showEth: false };
  }

  if (mode === 'mode1') {
    const ev = evaluateWorkTimeline(state.workProgress ?? 0, {
      massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40,
      pullAngleDeg: state.pullAngleDeg ?? 30, muK: state.muK ?? 0.30,
      initialSpeedMs: state.initialSpeedMs ?? 0, distanceM: state.distanceM ?? 8, g: state.g
    });
    const eNow = ev.ekNow + ev.epNow + ev.eThermalNow;
    const ref = Math.max(1, eNow);
    return {
      title: 'งานที่ป้อน → พลังงานสะสม (ระบบเปิด)',
      isOpenSystem: true,
      ek: ev.ekNow,
      ep: ev.epNow,
      es: 0,
      eth: ev.eThermalNow,
      eTotal: eNow,
      ref,
      showEs: false,
      showEp: ev.epNow > 0.05,
      showEth: true
    };
  }

  if (mode === 'mode2') {
    const ev = evaluateSpringInclineAt(state.simTime2 ?? 0, {
      massKg: state.massKg2 ?? 2, springK: state.springK ?? 300,
      springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20, g: state.g
    });
    const m2Title = (state.muK2 ?? 0.20) > 1e-4 ? 'อนุรักษ์พลังงานรวม (มีแรงเสียดทาน): สปริง & พื้นเอียง' : 'อนุรักษ์พลังงานกล: สปริง & พื้นเอียง';
    return { title: m2Title, isOpenSystem: false, ek: ev.ekNow, ep: ev.epNow, es: ev.esNow, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref: Math.max(1, ev.eInputRef), showEs: true, showEp: true, showEth: true };
  }

  if (mode === 'mode3') {
    const ev = evaluateCoasterAt(state.simTime3 ?? 0, {
      radiusM: state.coasterR ?? 2.0, hRatio: state.coasterHRatio ?? 2.5,
      massKg: state.coasterMassKg ?? 2.0, muK: state.coasterMuK ?? 0, g: state.g
    });
    const m3Title = (state.coasterMuK ?? 0) > 1e-4 ? 'อนุรักษ์พลังงานรวม (มีแรงเสียดทาน): รางโค้ง & ห่วง' : 'อนุรักษ์พลังงานกล: รางโค้ง & ห่วง';
    return { title: m3Title, isOpenSystem: false, ek: ev.ekNow, ep: ev.epNow, es: 0, eth: ev.eThermalNow, eTotal: ev.eTotalNow, ref: Math.max(1, ev.eInputRef), showEs: false, showEp: true, showEth: true };
  }

  const ev = evaluatePowerHoistAt(state.simTime4 ?? 0, {
    massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500,
    motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0, g: state.g
  });
  const eNow = ev.ekNow + ev.epNow + ev.eThermalNow;
  return {
    title: 'งานมอเตอร์กว้าน → พลังงานสะสม (ระบบเปิด)',
    isOpenSystem: true,
    ek: ev.ekNow,
    ep: ev.epNow,
    es: 0,
    eth: ev.eThermalNow,
    eTotal: eNow,
    ref: Math.max(1, eNow),
    showEs: false,
    showEp: true,
    showEth: true
  };
}

/**
 * Live energy bars: open systems show exact Joules (Ek + Ep + Eth = รวม),
 * closed systems show percentages against dashed 100% E0 reference line.
 */
export function renderEnergyBarsOnCanvas(ctx, w, h, state, isDark = true) {
  const c = getColors(isDark);
  const snap = computeEnergySnapshot(state);

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const compact = w < 300 || h < 160;
  const padL = compact ? 10 : 16;
  const padR = compact ? 10 : 16;
  const padT = compact ? 24 : 30;
  const padB = compact ? 24 : 30;
  const plotW = Math.max(80, w - padL - padR);
  const plotH = Math.max(40, h - padT - padB);

  ctx.fillStyle = c.muted;
  ctx.font = `600 ${compact ? 9.5 : 11}px Sarabun, Kanit, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(snap.title, padL, 5);

  const bars = [{ label: 'Ek', val: snap.ek, color: c.ek }];
  if (snap.showEp !== false) bars.push({ label: 'Ep', val: snap.ep, color: c.ep });
  if (snap.showEs !== false) bars.push({ label: 'Es', val: snap.es, color: c.es });
  if (snap.showEth !== false) bars.push({ label: 'Eth', val: snap.eth, color: c.eth });
  const totalDisplay = snap.isOpenSystem
    ? bars.reduce((acc, item) => acc + Math.round(item.val), 0)
    : snap.eTotal;
  bars.push({ label: 'รวม', val: snap.isOpenSystem ? totalDisplay : snap.eTotal, color: c.etot, isTotal: true });

  const maxVal = Math.max(snap.ref, snap.eTotal, totalDisplay) * 1.24;
  const slotW = plotW / bars.length;
  const barW = Math.max(14, slotW * 0.60);

  // Draw dashed reference line first so labels sit crisply above it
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
      ctx.font = `600 ${compact ? 9 : 10.5}px Sarabun, Kanit, sans-serif`;
      ctx.fillText(b.label, bx + barW * 0.5, padT + plotH + 4);
    } else {
      drawWeMathTokens(ctx, tokenizeCanvasMath(b.label), bx + barW * 0.5, padT + plotH + 10, c.text, compact ? 9.5 : 11, '600', 'Sarabun, Kanit, sans-serif', 'center', null);
    }

    const txt = snap.isOpenSystem
      ? `${Math.round(b.val)} J`
      : `${Math.round((b.val / Math.max(1e-6, snap.ref)) * 100)}%`;
    ctx.fillStyle = b.color;
    ctx.font = `700 ${compact ? 8.5 : 10}px Sarabun, Kanit, sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(txt, bx + barW * 0.5, Math.max(padT + 10, padT + plotH - bh - 5));
  });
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
    const prof = sampleSpringInclineProfile({ massKg: state.massKg2 ?? 2, springK: state.springK ?? 300, springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20, g: state.g }, 40);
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
    const { points } = sampleCoasterLoopNormals({ radiusM: state.coasterR ?? 2, hRatio: state.coasterHRatio ?? 2.5, massKg: state.coasterMassKg ?? 2, muK: state.coasterMuK ?? 0, g: state.g }, 48);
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

  const { points, sol } = samplePowerCurves({ massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500, motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0, g: state.g }, 40);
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
