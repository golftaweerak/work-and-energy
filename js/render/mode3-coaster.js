/**
 * Mode 3 Renderer: Roller Coaster Track & Critical Loop-the-Loop (2.5R)
 * ZERO roundRect() calls — frameless drawCleanLabel + flushCleanLabels.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=17';
import { evaluateCoasterAt, sampleCoasterLoopNormals } from '../core/physics-coaster.js?v=17';
import { renderCoasterLab3D } from './pbr-lab-engine.js?v=17';

export function drawCoasterNormalStrip(ctx, panelRect, simData, params, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const gx = panelRect.x;
  const gy = panelRect.y;
  const gw = Math.max(140, panelRect.w);
  const gh = Math.max(54, panelRect.h);
  const { points, sol } = sampleCoasterLoopNormals(params, 72);

  let minN = -1.5;
  let maxN = 8.0;
  for (const p of points) {
    if (p.nRatio < minN) minN = p.nRatio;
    if (p.nRatio > maxN) maxN = p.nRatio;
  }
  const yMax = maxN * 1.12;
  const yMin = Math.min(-0.8, minN * 1.12);
  const span = Math.max(1, yMax - yMin);
  const toX = (deg) => gx + (deg / 360) * gw;
  const toY = (val) => gy + gh - ((val - yMin) / span) * gh;
  const yZero = toY(0);

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.80)';
  ctx.fillRect(gx, gy, gw, gh);

  // Danger zone N <= 0
  ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
  ctx.fillRect(gx, yZero, gw, Math.max(0, gy + gh - yZero));

  // Zero line
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.80)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(gx, yZero); ctx.lineTo(gx + gw, yZero); ctx.stroke();
  ctx.setLineDash([]);

  // N/mg curve
  ctx.strokeStyle = isDark ? '#c084fc' : '#7c3aed';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  points.forEach((p, idx) => {
    const px = toX(p.deg);
    const py = toY(p.nRatio);
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Top of loop marker (180°)
  const x180 = toX(180);
  ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.45)' : 'rgba(51,65,85,0.40)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x180, gy); ctx.lineTo(x180, gy + gh); ctx.stroke();

  // Current dot
  const tPal = getTikzPalette(isDark);
  if (simData.seg === 'loop') {
    const deg = (simData.theta * 180) / Math.PI;
    ctx.fillStyle = simData.N <= 0.1 ? tPal.mg : tPal.v;
    ctx.beginPath(); ctx.arc(toX(deg), toY(simData.N / sol.mg), 4.5, 0, Math.PI * 2); ctx.fill();
  }

  const labelBox = { x: gx - 50, y: gy - 12, w: gw + 68, h: gh + 28 };
  drawCleanLabel(ctx, 'N/mg', gx - 6, gy + 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', fontSize: 9.5, palette: pal }));
  drawCleanLabel(ctx, '180° (ยอด)', x180, gy + gh + 10, labelBox, { isDark, tier: 'secondary', fontSize: 9.5, palette: pal });
  drawCleanLabel(ctx, compact ? 'N = 0 หลุดโค้ง' : 'เส้นแดง N = 0 (ต่ำกว่านี้รถหลุดโค้ง)', gx + gw - 6, yZero - 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', color: tPal.mg, fontSize: 9.5, palette: pal }));
  ctx.restore();
}

export function renderMode3Coaster(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const params = {
    radiusM: state.coasterR ?? 2.0,
    hRatio: state.coasterHRatio ?? 2.5,
    massKg: state.coasterMassKg ?? 2.0,
    muK: state.coasterMuK ?? 0,
    g: state.g
  };
  const simData = evaluateCoasterAt(state.simTime3 ?? 0, params);
  const sol = simData.solution;
  const isSplit3B = state.mode3SubView === '3B' && !hideBottomPanel;
  const bottomH = isSplit3B ? Math.min(118, Math.max(80, Math.round(rect.h * 0.24))) : 0;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: Math.max(120, rect.h - bottomH) };

  const res3d = renderCoasterLab3D(ctx, stageRect, simData, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };
  if (res3d.rendered) {
    drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of res3d.fbdLabels) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
      q.push({ text: `v = ${simData.vMs.toFixed(2)} m/s`, sx: res3d.anchors.velTip.sx + 6, sy: res3d.anchors.velTip.sy - 10, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.v, fontSize: 11, weight: '600', palette: pal }) });
    }
    flushCleanLabels(ctx, q, { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 }, { isDark, dropSecondary: compact, palette: pal });
  }

  const isNarrow = compact || rect.w < 430;
  const statusCol = simData.phase === 'detached' ? tPal.mg : (sol.hRatio >= 2.5 ? tPal.v : tPal.ek);
  const tele = simData.phase === 'detached'
    ? (isNarrow ? 'หลุดโค้ง! N = 0' : `หลุดโค้งที่ ${sol.detachInfo?.thetaDeg.toFixed(1)}° (N = 0, โปรเจกไทล์)`)
    : (isNarrow
      ? `h0 = ${sol.hRatio.toFixed(2)}R • N = ${simData.N.toFixed(1)} N`
      : `h0 = ${sol.hRatio.toFixed(2)}R  •  N = ${simData.N.toFixed(1)} N  •  v = ${simData.vMs.toFixed(2)} m/s  •  v_top(min) = ${sol.vTopCritical.toFixed(2)} m/s`);
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: statusCol, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal }));

  if (isSplit3B) {
    drawCoasterNormalStrip(ctx, { x: rect.x + 52, y: stageRect.y + stageRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(54, bottomH - 30) }, simData, params, { isDark, pal, compact: isNarrow });
  }
}
