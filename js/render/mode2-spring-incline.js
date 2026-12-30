/**
 * Mode 2 Renderer: Elastic Spring Launcher & Rough Incline (2A 3D, 2B Energy Strip)
 * ZERO roundRect() calls — frameless drawCleanLabel + flushCleanLabels.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=11';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=11';
import { makeCanvasMathOpts } from '../core/math-render.js?v=29';
import { evaluateSpringInclineAt, sampleSpringInclineProfile } from '../core/physics-spring-incline.js?v=29';
import { renderSpringIncline3D } from './pbr-lab-engine.js?v=29';

export function drawSpringEnergyStrip(ctx, panelRect, simData, params, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const gx = panelRect.x;
  const gy = panelRect.y;
  const gw = Math.max(140, panelRect.w);
  const gh = Math.max(54, panelRect.h);
  const prof = sampleSpringInclineProfile(params, 60);
  const eMax = Math.max(1, prof.e0 * 1.12);

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.80)';
  ctx.fillRect(gx, gy, gw, gh);

  const toX = (s) => gx + (s / Math.max(0.5, prof.sEnd)) * gw;
  const toY = (e) => gy + gh - (e / eMax) * gh;

  const drawCurve = (key, color, dash = []) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.setLineDash(dash);
    ctx.beginPath();
    prof.points.forEach((p, idx) => {
      const px = toX(p.s);
      const py = toY(p[key]);
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  };

  const tPal = getTikzPalette(isDark);
  drawCurve('eTotal', isDark ? 'rgba(248,250,252,0.55)' : 'rgba(15,23,42,0.48)', [4, 4]);
  drawCurve('es', isDark ? '#38bdf8' : '#0369a1');
  drawCurve('ep', tPal.ep);
  drawCurve('ek', tPal.ek);
  drawCurve('eth', tPal.f);

  const curX = toX(Math.min(prof.sEnd, simData.sM));
  ctx.strokeStyle = isDark ? '#e2e8f0' : '#0f172a';
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.moveTo(curX, gy); ctx.lineTo(curX, gy + gh); ctx.stroke();

  const labelBox = { x: gx - 48, y: gy - 12, w: gw + 64, h: gh + 28 };
  drawCleanLabel(ctx, 'E (J)', gx - 6, gy + 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', fontSize: 9.5, palette: pal }));
  drawCleanLabel(ctx, compact ? 'Ek • Ep • Es • Eth' : 'ส้ม: Eth  •  ฟ้า: Es  •  เขียว: Ep  •  เหลือง: Ek  •  ประ: E0', gx + gw * 0.5, gy + gh + 10, labelBox, makeCanvasMathOpts({ isDark, tier: 'secondary', fontSize: 9.5, palette: pal }));
  ctx.restore();
}

export function renderMode2SpringIncline(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const tPal = getTikzPalette(isDark);
  const params = {
    massKg: state.massKg2 ?? 2.0,
    springK: state.springK ?? 300,
    springX0: state.springX0 ?? 0.65,
    inclineDeg: state.inclineDeg ?? 30,
    muK: state.muK2 ?? 0.20,
    g: state.g
  };
  const simData = evaluateSpringInclineAt(state.simTime2 ?? 0, params);
  const isSplit2B = state.mode2SubView === '2B' && !hideBottomPanel;
  const bottomH = isSplit2B ? Math.min(118, Math.max(80, Math.round(rect.h * 0.24))) : 0;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: Math.max(120, rect.h - bottomH) };

  const res3d = renderSpringIncline3D(ctx, stageRect, simData, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };
  if (res3d.rendered) {
    drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of res3d.fbdLabels) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
      q.push({ text: `v = ${Math.abs(simData.vMs).toFixed(2)} m/s`, sx: res3d.anchors.velTip.sx, sy: res3d.anchors.velTip.sy - 12, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.v, fontSize: 11, weight: '600', palette: pal }) });
    }
    if (res3d.anchors.block) {
      q.push({ text: `m = ${simData.solution.massKg.toFixed(1)} kg`, sx: res3d.anchors.block.sx, sy: res3d.anchors.block.sy + 12, priority: 2, opts: makeCanvasMathOpts({ isDark, fontSize: 11, palette: pal }) });
    }
    flushCleanLabels(ctx, q, { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 }, { isDark, dropSecondary: compact, palette: pal });
  }

  const sol = simData.solution;
  const isNarrow = compact || rect.w < 430;
  const tele = isNarrow
    ? `s = ${simData.sM.toFixed(2)} m • Eth = ${simData.eThermalNow.toFixed(1)} J`
    : `E0 = ${sol.e0.toFixed(1)} J  •  s = ${simData.sM.toFixed(2)} / ${sol.sMax.toFixed(2)} m  •  h = ${simData.hM.toFixed(2)} m  •  Eth = ${simData.eThermalNow.toFixed(1)} J`;
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({
    isDark, align: 'left', color: sol.stuckOnIncline ? tPal.ek : tPal.ink, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal
  }));

  if (isSplit2B) {
    drawSpringEnergyStrip(ctx, { x: rect.x + 52, y: stageRect.y + stageRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(54, bottomH - 30) }, simData, params, { isDark, pal, compact: isNarrow });
  }
}
