/**
 * Mode 1 Renderer: Work of Constant Angled Force (1A) & Variable Force F(x) (1B)
 * ZERO roundRect() calls — frameless drawCleanLabel + flushCleanLabels.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=28';
import {
  evaluateWorkTimeline,
  evaluateVariableTimeline,
  sampleVariableForceCurve
} from '../core/physics-work.js?v=28';
import { renderWorkLab3D } from './pbr-lab-engine.js?v=28';

let lastScrubberRect = null;
export function getLastWorkScrubberRect() {
  return lastScrubberRect;
}

export function drawVariableForceGraph(ctx, graphRect, params, ev, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const gx = graphRect.x;
  const gy = graphRect.y;
  const gw = Math.max(120, graphRect.w);
  const gh = Math.max(58, graphRect.h);

  const curve = sampleVariableForceCurve(params, 96);
  const L = curve.L;
  const maxAbs = Math.max(20, curve.maxF, Math.abs(curve.minF));
  const yMax = curve.minF < 0 ? maxAbs * 1.18 : curve.maxF * 1.18;
  const yMin = curve.minF < 0 ? -maxAbs * 1.18 : 0;
  const spanY = Math.max(1, yMax - yMin);

  const toX = (x) => gx + (x / L) * gw;
  const toY = (f) => gy + gh - ((f - yMin) / spanY) * gh;
  const yZero = toY(0);

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.80)';
  ctx.fillRect(gx, gy, gw, gh);

  // Shaded area ∫F(x)dx from 0 to ev.x (positive orange-amber, negative red)
  const curX = ev.x;
  if (curX > 0.01) {
    let segStart = 0;
    const drawSeg = (pts, isPos) => {
      if (pts.length < 2) return;
      ctx.fillStyle = isPos ? 'rgba(249, 115, 22, 0.42)' : 'rgba(239, 68, 68, 0.36)';
      ctx.beginPath();
      ctx.moveTo(toX(pts[0].x), yZero);
      for (const p of pts) ctx.lineTo(toX(p.x), toY(p.f));
      ctx.lineTo(toX(pts[pts.length - 1].x), yZero);
      ctx.closePath();
      ctx.fill();
    };
    let posPts = [];
    let negPts = [];
    for (const pt of curve.points) {
      if (pt.x > curX) break;
      if (pt.f >= 0) {
        if (negPts.length) { negPts.push({ x: pt.x, f: 0 }); drawSeg(negPts, false); negPts = []; }
        posPts.push(pt);
      } else {
        if (posPts.length) { posPts.push({ x: pt.x, f: 0 }); drawSeg(posPts, true); posPts = []; }
        negPts.push(pt);
      }
      segStart = pt.x;
    }
    if (curX > segStart) {
      const endPt = { x: curX, f: ev.fNow };
      if (ev.fNow >= 0) posPts.push(endPt);
      else negPts.push(endPt);
    }
    drawSeg(posPts, true);
    drawSeg(negPts, false);
  }

  // Zero axis + frame axes
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.40)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx, gy + gh);
  ctx.moveTo(gx, yZero);
  ctx.lineTo(gx + gw, yZero);
  ctx.stroke();

  const tPal = getTikzPalette(isDark);
  // Curve stroke
  ctx.strokeStyle = tPal.f;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  curve.points.forEach((pt, idx) => {
    const px = toX(pt.x);
    const py = toY(pt.f);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Active scrubber line & dot
  const sx = toX(curX);
  const sy = toY(ev.fNow);
  ctx.strokeStyle = tPal.p;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx, gy);
  ctx.lineTo(sx, gy + gh);
  ctx.stroke();

  ctx.fillStyle = tPal.p;
  ctx.beginPath();
  ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const labelBox = { x: gx - 52, y: gy - 14, w: gw + 74, h: gh + 40 };
  drawCleanLabel(ctx, 'F (N)', gx - 8, gy + 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', fontSize: 10, palette: pal }));
  drawCleanLabel(ctx, `${yMax.toFixed(0)}`, gx - 6, gy + 16, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, '0', gx - 6, yZero, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, '0', gx, gy + gh + 10, labelBox, { isDark, align: 'center', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, `${L.toFixed(0)} m`, gx + gw, gy + gh + 10, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  if (!compact) {
    drawCleanLabel(ctx, 'ตำแหน่ง x (m) — ลากบนกราฟเพื่อปรับระยะกระจัด', gx + gw * 0.5, gy + gh + 22, labelBox, makeCanvasMathOpts({
      isDark, tier: 'secondary', fontSize: 10, palette: pal
    }));
  }
  drawCleanLabel(
    ctx,
    `W = ∫F dx = ${ev.workJ.toFixed(1)} J  •  ΔEk = ${ev.deltaEk.toFixed(1)} J`,
    gx + gw - 8,
    gy + 12,
    labelBox,
    makeCanvasMathOpts({ isDark, align: 'right', color: tPal.p, fontSize: compact ? 10 : 11, weight: '600', palette: pal })
  );
  ctx.restore();

  return { x: gx, y: gy, w: gw, h: gh, L };
}

export function renderMode1Work(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const sub = state.mode1SubView || '1A';
  const is1B = sub === '1B';
  const isSplit1B = is1B && !hideBottomPanel;
  const mechSafe = isSplit1B && state.layers?.showMechBar && rect.w >= 680 ? 116 : 0;
  const availH = Math.max(120, Math.min(rect.h, rect.h - mechSafe));
  const stageH = isSplit1B ? Math.max(110, availH * 0.50) : rect.h;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };

  if (is1B) {
    const varParams = {
      varProfile: state.varProfile || 'spring',
      distanceM: state.distanceM ?? 8,
      varPeakForceN: state.varPeakForceN ?? 80,
      massKg: state.massKg ?? 5,
      initialSpeedMs: state.initialSpeedMs ?? 0,
      g: state.g
    };
    const ev = evaluateVariableTimeline(state.varX ?? 4.0, varParams);
    const res3d = renderWorkLab3D(ctx, stageRect, ev, state, cam, isDark, true);
    if (!res3d.rendered) return { fellBack: true };
    if (res3d.rendered) {
      const tPal = getTikzPalette(isDark);
      drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
      const q = [];
      for (const fl of res3d.fbdLabels) {
        q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
      }
      if (res3d.anchors.forceTip && state.layers?.showForceVec !== false) {
        q.push({ text: `F = ${ev.fNow.toFixed(1)} N`, sx: res3d.anchors.forceTip.sx, sy: res3d.anchors.forceTip.sy - 12, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.f, fontSize: 11, weight: '700', palette: pal }) });
      }
      if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
        const vAnchor = res3d.anchors.velMid || res3d.anchors.velTip;
        q.push({ text: `v = ${ev.vMs.toFixed(2)} m/s`, sx: vAnchor.sx, sy: vAnchor.sy - 30, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.v, fontSize: 11, weight: '600', palette: pal }) });
      }
      if (res3d.anchors.block) {
        q.push({ text: `m = ${ev.massKg.toFixed(1)} kg`, sx: res3d.anchors.block.sx, sy: res3d.anchors.block.sy + 10, priority: 2, opts: makeCanvasMathOpts({ isDark, fontSize: 11, palette: pal }) });
      }
      flushCleanLabels(ctx, q, { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 }, { isDark, dropSecondary: compact, palette: pal });
    }
    const tele = compact || rect.w < 430
      ? `x = ${ev.x.toFixed(1)} m • W = ${ev.workJ.toFixed(1)} J`
      : `x = ${ev.x.toFixed(2)} m  •  F(x) = ${ev.fNow.toFixed(1)} N  •  W = ${ev.workJ.toFixed(1)} J  •  ΔEk = ${ev.deltaEk.toFixed(1)} J`;
    drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({ isDark, align: 'left', color: getTikzPalette(isDark).p, fontSize: compact ? 10.5 : 12, weight: '600', palette: pal }));

    if (isSplit1B) {
      lastScrubberRect = drawVariableForceGraph(
        ctx,
        { x: rect.x + 56, y: rect.y + stageH + 18, w: Math.max(140, rect.w - 84), h: Math.max(66, availH - stageH - 48) },
        varParams,
        ev,
        { isDark, pal, compact: compact || rect.w < 430 }
      );
    } else {
      lastScrubberRect = null;
    }
    return;
  }

  lastScrubberRect = null;
  const simData = evaluateWorkTimeline(state.workProgress ?? 0, {
    massKg: state.massKg ?? 5,
    pullForceN: state.pullForceN ?? 40,
    pullAngleDeg: state.pullAngleDeg ?? 30,
    muK: state.muK ?? 0.30,
    initialSpeedMs: state.initialSpeedMs ?? 0,
    distanceM: state.distanceM ?? 8,
    g: state.g
  });
  const sol = simData.solution;
  const res3d = renderWorkLab3D(ctx, stageRect, simData, state, cam, isDark, false);
  if (!res3d.rendered) return { fellBack: true };
  const tPal = getTikzPalette(isDark);

  if (res3d.rendered) {
    drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of res3d.fbdLabels) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if ((res3d.anchors.pullRing || res3d.anchors.forceTip) && state.layers?.showForceVec !== false) {
      const fPt = res3d.anchors.pullRing
        ? { sx: res3d.anchors.pullRing.sx + 4, sy: res3d.anchors.pullRing.sy - 16 }
        : { sx: res3d.anchors.forceTip.sx + 8, sy: res3d.anchors.forceTip.sy - 38 };
      q.push({ text: `F = ${sol.pullForceN.toFixed(0)} N (${sol.pullAngleDeg.toFixed(0)}°)`, sx: fPt.sx, sy: fPt.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.f, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
      const vAnchor = res3d.anchors.velMid || res3d.anchors.velTip;
      q.push({ text: `v = ${simData.vMs.toFixed(2)} m/s`, sx: vAnchor.sx, sy: vAnchor.sy - 30, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal.v, fontSize: 11, weight: '600', palette: pal }) });
    }
    if (res3d.anchors.liftMid && sol.isLifted && simData.yM > 0.02) {
      q.push({ text: `y = ${simData.yM.toFixed(2)} m`, sx: res3d.anchors.liftMid.sx - 10, sy: res3d.anchors.liftMid.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, align: 'right', color: tPal.ep, fontSize: 10.5, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.liftNotice && sol.isLifted) {
      q.push({
        text: compact ? 'F sinθ > mg → ลอยตัว (N = 0)' : `F sinθ (${sol.Fy.toFixed(1)} N) ≥ mg (${sol.mg.toFixed(1)} N) → ลอยพ้นพื้น (N = 0)`,
        sx: res3d.anchors.liftNotice.sx,
        sy: res3d.anchors.liftNotice.sy + 14,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, color: tPal.ek, fontSize: compact ? 10 : 11, weight: '700', palette: pal })
      });
    }
    if (res3d.anchors.block) {
      q.push({ text: `m = ${sol.massKg.toFixed(1)} kg`, sx: res3d.anchors.block.sx, sy: res3d.anchors.block.sy + 10, priority: 2, opts: makeCanvasMathOpts({ isDark, fontSize: 11, palette: pal }) });
    }
    flushCleanLabels(ctx, q, { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 }, { isDark, dropSecondary: compact, palette: pal });
  }

  const isNarrow = compact || rect.w < 430;
  const tele = sol.isLifted
    ? (isNarrow ? 'F sinθ ≥ mg → ลอยตัว (N = 0)' : `ลอยพ้นพื้น (F sinθ = ${sol.Fy.toFixed(1)} N ≥ mg = ${sol.mg.toFixed(1)} N)  •  N = 0 N  •  Wnet = ${simData.wNetNow.toFixed(1)} J`)
    : (isNarrow
      ? `N = ${sol.N.toFixed(1)} N • fk = ${sol.fk.toFixed(1)} N`
      : `N = ${sol.N.toFixed(1)} N  •  fk = ${sol.fk.toFixed(1)} N  •  Wnet = ${simData.wNetNow.toFixed(1)} J  •  ΔEk = ${(simData.ekNow - sol.ekInitial).toFixed(1)} J`);
  drawCleanLabel(ctx, tele, rect.x + 14, rect.y + 18, rect, makeCanvasMathOpts({
    isDark, align: 'left', color: sol.isLifted ? tPal.ek : tPal.v, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal
  }));
}
