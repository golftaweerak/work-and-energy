/**
 * Mode 4 Renderer: Mechanical Power & Winch Hoist (4A 3D, 4B P-t / v-t Curve)
 * ZERO roundRect() calls — frameless drawCleanLabel + flushCleanLabels.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=13';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=13';
import { makeCanvasMathOpts } from '../core/math-render.js?v=37';
import { evaluatePowerHoistAt, samplePowerCurves } from '../core/physics-power.js?v=37';
import { renderPowerWinch3D } from './pbr-lab-engine.js?v=37';

export function drawPowerVelocityGraph(ctx, panelRect, simData, params, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const gx = panelRect.x;
  const gy = panelRect.y;
  const gw = Math.max(140, panelRect.w);
  const gh = Math.max(54, panelRect.h);
  const { points, sol } = samplePowerCurves(params, 64);

  const tMax = Math.max(1, sol.tTotal);
  const pMax = Math.max(100, sol.pInputMaxW * 1.15);
  const vMax = Math.max(0.5, sol.vMax * 1.22);

  const toX = (t) => gx + (t / tMax) * gw;
  const toYp = (p) => gy + gh - (p / pMax) * gh;
  const toYv = (v) => gy + gh - (v / vMax) * gh;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.80)';
  ctx.fillRect(gx, gy, gw, gh);

  // Terminal velocity dashed asymptote
  const yTerm = toYv(sol.vMax);
  ctx.save();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(gx, yTerm); ctx.lineTo(gx + gw, yTerm); ctx.stroke();
  ctx.restore();

  const tPal = getTikzPalette(isDark);
  // P_out(t) orange curve
  ctx.strokeStyle = tPal.f;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  points.forEach((pt, idx) => {
    const px = toX(pt.t);
    const py = toYp(pt.pOut);
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // v(t) emerald curve
  ctx.strokeStyle = tPal.v;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  points.forEach((pt, idx) => {
    const px = toX(pt.t);
    const py = toYv(pt.v);
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Current time cursor
  const cx = toX(simData.tSec);
  ctx.strokeStyle = tPal.p;
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx, gy + gh); ctx.stroke();

  const labelBox = { x: gx - 50, y: gy - 12, w: gw + 68, h: gh + 28 };
  drawCleanLabel(ctx, `v_max=${sol.vMax.toFixed(2)}`, gx + gw - 6, yTerm - 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', color: tPal.v, fontSize: 9.5, palette: pal }));
  drawCleanLabel(ctx, compact ? 'P(t) • v(t)' : 'ส้ม: Pout(t)  •  เขียว: v(t) → vmax', gx + gw * 0.5, gy + gh + 10, labelBox, makeCanvasMathOpts({ isDark, tier: 'secondary', fontSize: 9.5, palette: pal }));
  ctx.restore();
}

export function renderMode4Power(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const params = {
    massKg: state.hoistMassKg ?? 50,
    pMaxW: state.hoistPMaxW ?? 1500,
    motorEffPct: state.motorEffPct ?? 80,
    angleDeg: state.hoistAngleDeg ?? 90,
    muK: state.hoistMuK ?? 0,
    g: state.g
  };
  const simData = evaluatePowerHoistAt(state.simTime4 ?? 0, params);
  const sol = simData.solution;
  const isSplit4B = state.mode4SubView === '4B' && !hideBottomPanel;
  const bottomH = isSplit4B ? Math.min(118, Math.max(80, Math.round(rect.h * 0.24))) : 0;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: Math.max(120, rect.h - bottomH) };

  const res3d = renderPowerWinch3D(ctx, stageRect, simData, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };
  if (res3d.rendered) {
    drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of res3d.fbdLabels) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
      q.push({ text: `v = ${simData.vMs.toFixed(2)} m/s`, sx: res3d.anchors.velTip.sx + 8, sy: res3d.anchors.velTip.sy - 8, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.v, fontSize: 11, weight: '600', palette: pal }) });
    }
    if (res3d.anchors.cargo) {
      q.push({ text: `m = ${sol.massKg.toFixed(0)} kg`, sx: res3d.anchors.cargo.sx, sy: res3d.anchors.cargo.sy, priority: 2, opts: makeCanvasMathOpts({ isDark, align: 'right', fontSize: 11, palette: pal }) });
    }
    flushCleanLabels(ctx, q, { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 }, { isDark, dropSecondary: compact, palette: pal });
  }

  const isNarrow = compact || rect.w < 430;
  const tele = isNarrow
    ? `${simData.pOutW.toFixed(0)} W • v = ${simData.vMs.toFixed(2)} m/s`
    : `P_out = ${simData.pOutW.toFixed(0)} W (${simData.pOutHp.toFixed(2)} hp)  •  v = ${simData.vMs.toFixed(2)} / ${sol.vMax.toFixed(2)} m/s  •  η = ${sol.overallEffMaxPct.toFixed(1)}%`;
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: tPal.ek, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));

  if (isSplit4B) {
    drawPowerVelocityGraph(ctx, { x: rect.x + 52, y: stageRect.y + stageRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(54, bottomH - 30) }, simData, params, { isDark, pal, compact: isNarrow });
  }
}
