/**
 * Procedural TikZ-Style 2D Diagram Renderer for Work & Energy 3D Lab (v2)
 * Pure Canvas 2D — ZERO roundRect() calls, synced 1:1 with core physics modules.
 *
 * v2 Upgrades:
 *   - printWhite: true -> solid #ffffff exam-sheet background, ultra-crisp dark ink,
 *     ZERO halo stroke (noHalo: true), forced hideHeader: true.
 *   - Vertical centering (~50%–52% of pane height) across all 4 modes (1A..4A).
 *   - Mode 1A: pull force F attached at mid-height right face (y = by), F cosθ clear
 *     of floor hatching, velocity v clear of N and F sinθ.
 *   - Mode 2A: spring parallel to incline, mg cosα & mg sinα always labeled, fk at
 *     bottom contact surface away from mg sinα.
 *   - Mode 3A: C1-smooth non-self-intersecting descent (x <= -1.25R) + horizontal
 *     lead-in into circular loop (0, R) + exit straightaway.
 *   - Mode 4A: circular Winch Drum with axle hub, rotation arrow & "มอเตอร์ (P)".
 */

import { flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import {
  getTikzPalette,
  drawTikzHatchedSurface,
  drawTikzStealthArrow,
  drawTikzCoilSpring,
  drawTikzMassBlock,
  drawTikzDimensionLine,
  drawTikzAngleArc
} from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=3';
import { evaluateWorkTimeline, evaluateVariableTimeline } from '../core/physics-work.js?v=3';
import { evaluateSpringInclineAt } from '../core/physics-spring-incline.js?v=3';
import { evaluateCoasterAt, RAMP_START_RATIO, RAMP_FLAT_RATIO, EXIT_END_RATIO } from '../core/physics-coaster.js?v=3';
import { evaluatePowerHoistAt } from '../core/physics-power.js?v=3';
import { drawVariableForceGraph } from './mode1-work.js?v=3';
import { drawSpringEnergyStrip } from './mode2-spring-incline.js?v=3';
import { drawCoasterNormalStrip } from './mode3-coaster.js?v=3';
import { drawPowerVelocityGraph } from './mode4-power.js?v=3';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG2RAD = Math.PI / 180;

function getEffectivePalette(isDark, transparentBg, printWhite) {
  if (printWhite) {
    return {
      isDark: false,
      printWhite: true,
      bg: '#ffffff',
      ink: '#0f172a',
      muted: '#334155',
      hatch: 'rgba(15, 23, 42, 0.45)',
      blockFill: '#e2e8f0',
      blockAltFill: '#dbeafe',
      woodFill: '#fde68a',
      v: '#047857',
      p: '#0369a1',
      f: '#c2410c',
      mg: '#b91c1c',
      n: '#6d28d9',
      t: '#6d28d9',
      ek: '#b45309',
      angle: '#a16207',
      accent: '#4338ca',
      halo: null
    };
  }
  const tp = getTikzPalette(isDark, { transparentBg });
  return { ...tp, printWhite: false };
}

function pushLabel(queue, text, sx, sy, { tp, lPal, color, align = 'center', fontSize = 11.5, weight = '600', tier = 'primary', priority = 1 } = {}) {
  const noHalo = Boolean(tp.printWhite);
  queue.push({
    text, sx, sy, priority,
    opts: makeCanvasMathOpts({
      isDark: tp.isDark,
      color: color || (tier === 'secondary' ? tp.muted : tp.ink),
      haloColor: noHalo ? null : tp.halo,
      haloWidth: noHalo ? 0 : 3.2,
      noHalo,
      align,
      fontSize: tp.printWhite ? fontSize * 1.08 : fontSize,
      weight,
      palette: lPal
    })
  });
}

function flushQueue(ctx, queue, rect, tp, lPal, compact) {
  if (!queue.length) return;
  flushCleanLabels(ctx, queue, {
    minX: rect.x + 12, maxX: rect.x + rect.w - 12,
    minY: rect.y + 12, maxY: rect.y + rect.h - 12
  }, { isDark: tp.isDark, minGap: 6, dropSecondary: compact && !tp.printWhite, palette: lPal });
}

function drawDiagramMode1(ctx, rect, state, tp, lPal, { compact = false, hideBottomPanel = false, hideHeader = false, setScrubber = null } = {}) {
  const is1B = state.mode1SubView === '1B';
  const showGraph = is1B && !hideBottomPanel && rect.h >= 210;
  const stageH = showGraph ? Math.max(105, rect.h * 0.54) : rect.h;
  const sRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };
  const q = [];
  const layers = state.layers || {};

  const margin = Math.max(28, sRect.w * 0.09);
  const blockW = clamp(sRect.w * (tp.printWhite ? 0.11 : 0.145), 48, 86);
  const blockH = blockW * 0.68;
  // Vertically centered around ~52% of pane height (floor slightly below center)
  const floorY = sRect.y + stageH * (tp.printWhite ? 0.60 : 0.58);

  drawTikzHatchedSurface(ctx, sRect.x + margin * 0.5, floorY, sRect.x + sRect.w - margin * 0.5, floorY, {
    side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 12, spacing: 9
  });

  if (is1B) {
    const varParams = {
      varProfile: state.varProfile || 'spring',
      distanceM: state.distanceM ?? 8,
      varPeakForceN: state.varPeakForceN ?? 80,
      massKg: state.massKg ?? 5,
      initialSpeedMs: state.initialSpeedMs ?? 0
    };
    const ev = evaluateVariableTimeline(state.varX ?? 4, varParams);
    const xStart = sRect.x + margin + 28;
    const xEnd = sRect.x + sRect.w - margin - blockW;
    const bx = xStart + (ev.x / ev.L) * Math.max(40, xEnd - xStart);
    const by = floorY - blockH * 0.5;

    if (ev.profile === 'spring') {
      drawTikzHatchedSurface(ctx, sRect.x + margin * 0.5, floorY, sRect.x + margin * 0.5, floorY - blockH * 1.65, {
        side: 'left', color: tp.ink, hatchColor: tp.hatch, depth: 10, spacing: 8
      });
      drawTikzCoilSpring(ctx, sRect.x + margin * 0.5, by, bx - blockW * 0.5, by, {
        coils: 7, amp: 8.5, lead: 7, color: tp.ink, lineWidth: 1.7
      });
    }

    drawTikzMassBlock(ctx, bx, by, blockW, blockH, { fill: tp.blockFill, stroke: tp.ink, lineWidth: 1.8 });
    pushLabel(q, 'm', bx, by + 1, { tp, lPal, fontSize: 12.5, weight: '700' });

    const fPx = clamp(Math.abs(ev.fNow) * 0.95, 0, Math.min(104, sRect.w * 0.19));
    if (layers.showForceVec !== false && fPx > 6) {
      const fDir = ev.fNow >= 0 ? 1 : -1;
      const fx0 = bx + fDir * (blockW * 0.5);
      drawTikzStealthArrow(ctx, fx0, by, fx0 + fDir * fPx, by, { color: tp.f, lineWidth: 2.3, originDot: true });
      pushLabel(q, `F = ${ev.fNow.toFixed(0)} N`, fx0 + fDir * (fPx + 8), by - 10, {
        tp, lPal, color: tp.f, align: fDir > 0 ? 'left' : 'right', fontSize: 11, weight: '700'
      });
    }
    const vPx = clamp(ev.vMs * 11, 0, Math.min(88, sRect.w * 0.17));
    if (layers.showVelocityVec !== false && vPx > 6) {
      const vy = by - blockH * 0.5 - 22;
      const vx0 = state.showFBD ? bx + 16 : bx;
      drawTikzStealthArrow(ctx, vx0, vy, vx0 + vPx, vy, { color: tp.v, lineWidth: 2.0, originDot: true });
      pushLabel(q, `v = ${ev.vMs.toFixed(1)} m/s`, vx0 + vPx + 8, vy - 2, { tp, lPal, color: tp.v, align: 'left', fontSize: 10.5 });
    }
    if (state.showFBD) {
      const fl = clamp(blockH * 0.95, 32, 46);
      drawTikzStealthArrow(ctx, bx, by, bx, by - fl, { color: tp.n, lineWidth: 2.0, originDot: true });
      drawTikzStealthArrow(ctx, bx, by, bx, by + fl, { color: tp.mg, lineWidth: 2.0 });
      pushLabel(q, 'N', bx - 10, by - fl + 2, { tp, lPal, color: tp.n, align: 'right', fontSize: 11.5, weight: '700' });
      pushLabel(q, 'mg', bx + 10, by + fl, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11.5, weight: '700' });
    }
    drawTikzDimensionLine(ctx, xStart, floorY + 26, bx, floorY + 26, { color: tp.p, tick: 4.5 });
    pushLabel(q, `x = ${ev.x.toFixed(1)} m`, (xStart + bx) * 0.5, floorY + 38, { tp, lPal, color: tp.p, fontSize: 10.5 });
    if (!hideHeader) {
      pushLabel(q, `W = ∫F dx = ${ev.workJ.toFixed(1)} J • ΔEk = ${ev.deltaEk.toFixed(1)} J`, sRect.x + 14, sRect.y + 18, { tp, lPal, align: 'left', color: tp.p, fontSize: compact ? 10 : 11.5 });
    }
    flushQueue(ctx, q, sRect, tp, lPal, compact);
    if (showGraph) {
      const sr = drawVariableForceGraph(ctx, { x: rect.x + 54, y: rect.y + stageH + 14, w: Math.max(140, rect.w - 78), h: Math.max(62, rect.h - stageH - 44) }, varParams, ev, { isDark: tp.isDark, pal: lPal, compact });
      setScrubber?.(sr);
    }
    return;
  }

  // Mode 1A: Constant Angled Force — F attached strictly at mid-height of right face (y = by)!
  const sim = evaluateWorkTimeline(state.workProgress ?? 0, {
    massKg: state.massKg ?? 5, pullForceN: state.pullForceN ?? 40,
    pullAngleDeg: state.pullAngleDeg ?? 30, muK: state.muK ?? 0.30,
    initialSpeedMs: state.initialSpeedMs ?? 0, distanceM: state.distanceM ?? 8
  });
  const sol = sim.solution;
  const xStart = sRect.x + sRect.w * (tp.printWhite ? 0.30 : 0.28);
  const xEnd = sRect.x + sRect.w * (tp.printWhite ? 0.56 : 0.54);
  const bx = xStart + (sim.xM / Math.max(1, sol.targetDist)) * Math.max(24, xEnd - xStart);
  const liftPx = sol.isLifted ? clamp(sim.yM * 24, 0, stageH * 0.24) : 0;
  const by = floorY - blockH * 0.5 - liftPx;

  drawTikzMassBlock(ctx, bx, by, blockW, blockH, { fill: tp.blockFill, stroke: tp.ink, lineWidth: 1.9 });
  pushLabel(q, 'm', state.showFBD ? bx - blockW * 0.28 : bx, by + 1, { tp, lPal, fontSize: 13, weight: '700' });

  const th = sol.pullAngleDeg * DEG2RAD;
  const fPx = clamp(sol.pullForceN * (tp.printWhite ? 2.1 : 1.75), 52, Math.min(138, sRect.w * 0.26));
  const fx0 = bx + blockW * 0.5;
  const fy0 = by; // Mid-height of right face — clears floor hatching!
  const fx1 = fx0 + Math.cos(th) * fPx;
  const fy1 = fy0 - Math.sin(th) * fPx;

  // Dashed horizontal reference + θ angle arc
  ctx.save();
  ctx.strokeStyle = tp.muted; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.05;
  ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.lineTo(fx0 + Math.max(46, fPx * 0.72), fy0); ctx.stroke();
  ctx.restore();
  if (sol.pullAngleDeg > 2) {
    drawTikzAngleArc(ctx, fx0, fy0, 30, -th, 0, { color: tp.angle, lineWidth: 1.5 });
    pushLabel(q, `θ = ${sol.pullAngleDeg.toFixed(0)}°`, fx0 + Math.cos(th * 0.5) * 48, fy0 - Math.sin(th * 0.5) * 34, { tp, lPal, color: tp.angle, fontSize: 10.5 });
  }

  // Pull force F + components (dashed) when FBD active
  if (layers.showForceVec !== false && sol.pullForceN > 0.5) {
    drawTikzStealthArrow(ctx, fx0, fy0, fx1, fy1, { color: tp.f, lineWidth: 2.4, originDot: true });
    pushLabel(q, `F = ${sol.pullForceN.toFixed(0)} N`, fx1 + 8, fy1 - 6, { tp, lPal, color: tp.f, align: 'left', fontSize: 11, weight: '700' });
    if (state.showFBD && sol.pullAngleDeg > 3) {
      drawTikzStealthArrow(ctx, fx0, fy0, fx1, fy0, { color: tp.f, dashed: true, lineWidth: 1.5 });
      drawTikzStealthArrow(ctx, fx0, fy0, fx0, fy1, { color: tp.f, dashed: true, lineWidth: 1.5 });
      // F cosθ right of tip (clears floor hatch); F sinθ right of vertical arrow tip (clears v!)
      pushLabel(q, 'F cosθ', fx1 + 8, fy0 + 2, { tp, lPal, color: tp.f, align: 'left', fontSize: 10, priority: 1 });
      pushLabel(q, 'F sinθ', fx0 + 8, fy1 + 2, { tp, lPal, color: tp.f, align: 'left', fontSize: 10, priority: 1 });
    }
  }

  // Velocity vector positioned cleanly ABOVE both N and F sinθ!
  const vPx = clamp(sim.vMs * 13, 0, 82);
  if (layers.showVelocityVec !== false && vPx > 6) {
    const vy = Math.min(by - blockH * 0.5 - 38, fy1 - 34);
    const vx0 = bx + 12;
    drawTikzStealthArrow(ctx, vx0, vy, vx0 + vPx, vy, { color: tp.v, lineWidth: 2.1, originDot: true });
    pushLabel(q, `v = ${sim.vMs.toFixed(1)} m/s`, vx0 + vPx + 8, vy, { tp, lPal, color: tp.v, align: 'left', fontSize: 10.5 });
  }

  if (state.showFBD) {
    const mgLen = clamp(blockH * 1.25, 42, 60);
    const nLen = sol.mg > 1e-6 ? mgLen * (sol.N / sol.mg) : 0;
    drawTikzStealthArrow(ctx, bx, by, bx, by + mgLen, { color: tp.mg, lineWidth: 2.1, originDot: true });
    pushLabel(q, 'mg', bx + 10, by + mgLen + 2, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11.5, weight: '700' });
    if (nLen > 4) {
      drawTikzStealthArrow(ctx, bx, by, bx, by - nLen, { color: tp.n, lineWidth: 2.1, originDot: true });
      pushLabel(q, 'N', bx - 10, by - nLen - 2, { tp, lPal, color: tp.n, align: 'right', fontSize: 11.5, weight: '700' });
    }
    if (sol.fk > 0.5) {
      const fkPx = clamp(sol.fk * 1.85, 28, 72);
      drawTikzStealthArrow(ctx, bx - blockW * 0.5, floorY - 4, bx - blockW * 0.5 - fkPx, floorY - 4, { color: tp.f, lineWidth: 2.1, originDot: true });
      pushLabel(q, 'fk', bx - blockW * 0.5 - fkPx - 8, floorY - 10, { tp, lPal, color: tp.f, align: 'right', fontSize: 11, weight: '700' });
    }
  }

  if (!hideHeader) {
    pushLabel(q, sol.isLifted ? 'กล่องลอยตัว! N = 0 N' : `N = ${sol.N.toFixed(1)} N • fk = ${sol.fk.toFixed(1)} N • Wnet = ${sim.wNetNow.toFixed(1)} J`, sRect.x + 14, sRect.y + 18, { tp, lPal, align: 'left', color: sol.isLifted ? tp.ek : tp.v, fontSize: compact ? 10 : 11.5 });
  }
  flushQueue(ctx, q, sRect, tp, lPal, compact);
}

function drawDiagramMode2(ctx, rect, state, tp, lPal, { compact = false, hideBottomPanel = false, hideHeader = false } = {}) {
  const is2B = state.mode2SubView === '2B';
  const bottomH = is2B && !hideBottomPanel && rect.h >= 210 ? Math.min(110, Math.max(76, Math.round(rect.h * 0.25))) : 0;
  const sRect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h - bottomH };
  const q = [];
  const layers = state.layers || {};

  const params = {
    massKg: state.massKg2 ?? 2.0, springK: state.springK ?? 300,
    springX0: state.springX0 ?? 0.65, inclineDeg: state.inclineDeg ?? 30, muK: state.muK2 ?? 0.20
  };
  const sim = evaluateSpringInclineAt(state.simTime2 ?? 0, params);
  const sol = sim.solution;
  const a = sol.alphaRad;

  const padX = tp.printWhite ? 90 : 48;
  const padY = tp.printWhite ? 58 : 74;
  const maxRampW = Math.max(120, sRect.w - padX * 2);
  const maxRampH = Math.max(100, sRect.h - padY * 2);
  const rampPx = Math.min(maxRampW / Math.max(0.45, Math.cos(a)), maxRampH / Math.max(0.32, Math.sin(a)));
  const triW = rampPx * Math.cos(a);
  const triH = rampPx * Math.sin(a);

  // Exact vertical & horizontal centering of the incline triangle bounding box
  const baseX = sRect.x + (sRect.w - triW) * 0.5;
  const baseY = sRect.y + (sRect.h + triH) * 0.5;
  const topX = baseX + triW;
  const topY = baseY - triH;

  ctx.save();
  ctx.strokeStyle = tp.muted; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.05;
  ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(topX, baseY); ctx.lineTo(topX, topY); ctx.stroke();
  ctx.restore();
  drawTikzHatchedSurface(ctx, baseX, baseY, topX, topY, { side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 11, spacing: 8 });
  drawTikzAngleArc(ctx, baseX, baseY, 34, -a, 0, { color: tp.angle, lineWidth: 1.5 });
  pushLabel(q, `α = ${sol.inclineDeg.toFixed(0)}°`, baseX + 46, baseY - 12, { tp, lPal, color: tp.angle, fontSize: 10.5, align: 'left' });

  const ux = Math.cos(a); const uy = -Math.sin(a);
  const nx = -Math.sin(a); const ny = -Math.cos(a); // perpendicular UP from ramp

  const bw = clamp(rampPx * 0.13, 34, 52);
  const bh = bw * 0.70;

  // Perpendicular steel stop plate at bottom of ramp
  ctx.save();
  ctx.strokeStyle = tp.ink; ctx.lineWidth = 3.4; ctx.lineCap = 'square';
  ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(baseX + nx * (bh * 1.15), baseY + ny * (bh * 1.15)); ctx.stroke();
  ctx.restore();

  const sMaxPlot = Math.max(sol.springX0 * 2.2, sol.sMax * 1.12, 2.8);
  const pxPerM = (rampPx - bw * 1.5 - 42) / sMaxPlot;
  const springRestPx = 42 + sol.springX0 * pxPerM;
  const blockS = sim.sM < sol.springX0
    ? 42 + (sol.springX0 - sim.springCompressionM) * pxPerM
    : springRestPx + (sim.sM - sol.springX0) * pxPerM;

  // Helical coil spring STRICTLY PARALLEL to incline plane along centerline y_local = bh * 0.5
  const sAnchorX = baseX + nx * (bh * 0.5);
  const sAnchorY = baseY + ny * (bh * 0.5);
  const sTipDist = Math.min(springRestPx, blockS);
  const sEndX = sAnchorX + ux * sTipDist;
  const sEndY = sAnchorY + uy * sTipDist;
  drawTikzCoilSpring(ctx, sAnchorX, sAnchorY, sEndX, sEndY, {
    coils: 6, amp: 7.5, lead: 6, color: tp.ink, lineWidth: 1.65
  });
  // Small perpendicular end cap when block has released from spring
  if (blockS > springRestPx + 2) {
    ctx.save();
    ctx.strokeStyle = tp.ink; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sEndX - nx * 8, sEndY - ny * 8);
    ctx.lineTo(sEndX + nx * 8, sEndY + ny * 8);
    ctx.stroke();
    ctx.restore();
  }

  const bx = baseX + ux * (blockS + bw * 0.5) + nx * (bh * 0.5);
  const by = baseY + uy * (blockS + bw * 0.5) + ny * (bh * 0.5);

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-a);
  drawTikzMassBlock(ctx, 0, 0, bw, bh, { fill: tp.blockAltFill, stroke: tp.ink, lineWidth: 1.8 });
  ctx.restore();
  pushLabel(q, 'm', bx, by + 1, { tp, lPal, fontSize: 11.5, weight: '700' });

  // Velocity offset parallel above block
  if (layers.showVelocityVec !== false && Math.abs(sim.vMs) > 0.1) {
    const sign = sim.vMs >= 0 ? 1 : -1;
    const vLen = clamp(Math.abs(sim.vMs) * 12, 22, 68);
    const vx0 = bx + nx * (bh * 0.9 + 14);
    const vy0 = by + ny * (bh * 0.9 + 14);
    drawTikzStealthArrow(ctx, vx0, vy0, vx0 + ux * sign * vLen, vy0 + uy * sign * vLen, { color: tp.v, lineWidth: 2.1, originDot: true });
    pushLabel(q, `v = ${Math.abs(sim.vMs).toFixed(1)} m/s`, vx0 + ux * sign * (vLen + 10), vy0 + uy * sign * (vLen + 10), { tp, lPal, color: tp.v, align: sign > 0 ? 'left' : 'right', fontSize: 10.5, weight: '700' });
  }

  // Exact FBD on incline: BOTH mg cosα & mg sinα ALWAYS labeled; fk strictly at bottom contact surface!
  if (state.showFBD) {
    const fl = clamp(bh * 1.65, 48, 66);
    const cLen = fl * Math.cos(a);
    const sLen = fl * Math.sin(a);
    drawTikzStealthArrow(ctx, bx, by, bx, by + fl, { color: tp.mg, lineWidth: 2.1, originDot: true });
    drawTikzStealthArrow(ctx, bx, by, bx + nx * cLen, by + ny * cLen, { color: tp.n, lineWidth: 2.1, originDot: true });
    pushLabel(q, 'mg', bx + 10, by + fl + 2, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11, weight: '700', priority: 1 });
    pushLabel(q, 'N', bx + nx * (cLen + 12), by + ny * (cLen + 12), { tp, lPal, color: tp.n, fontSize: 11, weight: '700', priority: 1 });

    // Dashed orthogonal components from CM
    drawTikzStealthArrow(ctx, bx, by, bx - nx * cLen, by - ny * cLen, { color: tp.mg, dashed: true, lineWidth: 1.4 });
    drawTikzStealthArrow(ctx, bx, by, bx - ux * sLen, by - uy * sLen, { color: tp.mg, dashed: true, lineWidth: 1.4 });
    pushLabel(q, 'mg cosα', bx - nx * (cLen + 14) + 18, by - ny * (cLen + 14) + 4, { tp, lPal, color: tp.mg, align: 'left', fontSize: 9.5, weight: '600', priority: 1 });
    pushLabel(q, 'mg sinα', bx - ux * (sLen + 18) + nx * 12, by - uy * (sLen + 18) + ny * 12, { tp, lPal, color: tp.mg, align: 'right', fontSize: 9.5, weight: '600', priority: 1 });

    if (sim.forces.Fs > 0.5) {
      drawTikzStealthArrow(ctx, bx - ux * bw * 0.5, by - uy * bw * 0.5, bx + ux * 28, by + uy * 28, { color: tp.f, lineWidth: 2.2, originDot: true });
      pushLabel(q, 'Fs', bx + ux * 38, by + uy * 38 - 8, { tp, lPal, color: tp.f, fontSize: 10.5, weight: '700', priority: 1 });
    }
    if (sim.forces.fk > 0.4) {
      const fDir = sim.forces.fkDir >= 0 ? 1 : -1;
      const fx0 = bx - nx * (bh * 0.5);
      const fy0 = by - ny * (bh * 0.5);
      const fkLen = 36;
      drawTikzStealthArrow(ctx, fx0, fy0, fx0 + ux * fDir * fkLen, fy0 + uy * fDir * fkLen, { color: tp.f, lineWidth: 2.0, originDot: true });
      pushLabel(q, 'fk', fx0 + ux * fDir * (fkLen + 10) - nx * 8, fy0 + uy * fDir * (fkLen + 10) - ny * 8, { tp, lPal, color: tp.f, fontSize: 10, weight: '700', priority: 1 });
    }
  }

  if (!hideHeader) {
    pushLabel(q, `E0 = ${sol.e0.toFixed(1)} J • s = ${sim.sM.toFixed(2)} m • Eth = ${sim.eThermalNow.toFixed(1)} J`, sRect.x + 14, sRect.y + 18, { tp, lPal, align: 'left', fontSize: compact ? 10 : 11.5 });
  }
  flushQueue(ctx, q, sRect, tp, lPal, compact);

  if (bottomH > 0) {
    drawSpringEnergyStrip(ctx, { x: rect.x + 52, y: sRect.y + sRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(52, bottomH - 28) }, sim, params, { isDark: tp.isDark, pal: lPal, compact });
  }
}

function drawDiagramMode3(ctx, rect, state, tp, lPal, { compact = false, hideBottomPanel = false, hideHeader = false } = {}) {
  const is3B = state.mode3SubView === '3B';
  const bottomH = is3B && !hideBottomPanel && rect.h >= 210 ? Math.min(110, Math.max(76, Math.round(rect.h * 0.25))) : 0;
  const sRect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h - bottomH };
  const q = [];
  const layers = state.layers || {};

  const params = {
    radiusM: state.coasterR ?? 2.0, hRatio: state.coasterHRatio ?? 2.5,
    massKg: state.coasterMassKg ?? 2.0, muK: state.coasterMuK ?? 0
  };
  const sim = evaluateCoasterAt(state.simTime3 ?? 0, params);
  const sol = sim.solution;
  const R = sol.R;

  const xMinW = RAMP_START_RATIO * R;
  const xMaxW = EXIT_END_RATIO * R;
  const spanX = (xMaxW - xMinW) + 0.5 * R;
  const spanY = Math.max(sol.h0, 2.5 * R) + 0.7 * R;

  const padX = tp.printWhite ? 52 : 28;
  const padY = tp.printWhite ? 48 : 66;
  const sc = Math.min((sRect.w - padX * 2) / spanX, (sRect.h - padY * 2) / spanY);
  const midWorldX = 0.5 * (xMinW + xMaxW);
  const ox = sRect.x + sRect.w * 0.5 - midWorldX * sc;
  const totalPxH = Math.max(sol.h0, 2.5 * R) * sc;
  const oy = sRect.y + (sRect.h + totalPxH) * 0.5;
  const toSX = (wx) => ox + wx * sc;
  const toSY = (wy) => oy - wy * sc;

  drawTikzHatchedSurface(ctx, sRect.x + (tp.printWhite ? 32 : 16), oy, sRect.x + sRect.w - (tp.printWhite ? 32 : 16), oy, { side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 10, spacing: 8 });

  // 2.5R reference line
  const yCrit = toSY(2.5 * R);
  ctx.save();
  ctx.strokeStyle = tp.v; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.moveTo(toSX(xMinW - 0.15 * R), yCrit); ctx.lineTo(toSX(0.9 * R), yCrit); ctx.stroke();
  ctx.restore();
  pushLabel(q, 'h_min = 2.5R', toSX(xMinW + 0.1 * R), yCrit - 12, { tp, lPal, color: tp.v, align: 'left', fontSize: 10.5, weight: '600', priority: 1 });

  // Non-self-intersecting C1 track: cosine descent -> horizontal lead-in -> circular loop -> exit
  const xStart = RAMP_START_RATIO * R;
  const xFlat = RAMP_FLAT_RATIO * R;
  const Lramp = xFlat - xStart;

  ctx.save();
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = tp.printWhite ? 2.6 : 2.3;
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const u = i / 40;
    const x = xStart + Lramp * u;
    const y = sol.h0 * 0.5 * (1 + Math.cos(Math.PI * u));
    if (i === 0) ctx.moveTo(toSX(x), toSY(y)); else ctx.lineTo(toSX(x), toSY(y));
  }
  ctx.lineTo(toSX(0), toSY(0)); // flat lead-in
  for (let i = 1; i <= 60; i += 1) {
    const th = (i / 60) * Math.PI * 2;
    ctx.lineTo(toSX(R * Math.sin(th)), toSY(R * (1 - Math.cos(th))));
  }
  ctx.lineTo(toSX(xMaxW), toSY(0));
  ctx.stroke();
  ctx.restore();

  // Loop center dot + R dimension
  ctx.save();
  ctx.fillStyle = tp.muted;
  ctx.beginPath(); ctx.arc(toSX(0), toSY(R), 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  drawTikzDimensionLine(ctx, toSX(0), toSY(R), toSX(R), toSY(R), { color: tp.muted, tick: 4.5 });
  pushLabel(q, 'R', toSX(R * 0.5), toSY(R) - 10, { tp, lPal, tier: 'secondary', fontSize: 11, priority: 2 });

  // Projectile dashed arc if detached
  if (sol.detached && sol.detachInfo) {
    const d = sol.detachInfo;
    ctx.save();
    ctx.strokeStyle = tp.mg; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 28; i += 1) {
      const tau = (i / 28) * d.tFall;
      const x = d.x + d.vx * tau;
      const y = Math.max(0, d.y + d.vy * tau - 0.5 * 9.81 * tau * tau);
      if (i === 0) ctx.moveTo(toSX(x), toSY(y)); else ctx.lineTo(toSX(x), toSY(y));
    }
    ctx.stroke();
    ctx.restore();
  }

  // Cart
  const cx = toSX(sim.x); const cy = toSY(sim.y);
  ctx.save();
  ctx.fillStyle = tp.blockAltFill; ctx.strokeStyle = tp.ink; ctx.lineWidth = 1.9;
  ctx.beginPath(); ctx.arc(cx, cy, tp.printWhite ? 9 : 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();

  if (layers.showVelocityVec !== false && sim.vMs > 0.2) {
    const vLen = clamp(sim.vMs * (tp.printWhite ? 7.0 : 5.5), 24, 62);
    drawTikzStealthArrow(ctx, cx, cy, cx + sim.tx * vLen, cy - sim.ty * vLen, { color: tp.v, lineWidth: 2.2, originDot: true });
    pushLabel(q, 'v', cx + sim.tx * (vLen + 11), cy - sim.ty * (vLen + 11), { tp, lPal, color: tp.v, fontSize: 11.5, weight: '700' });
  }

  if (state.showFBD) {
    const fScale = (tp.printWhite ? 46 : 36) / Math.max(1, sol.mg);
    const atTop = sim.seg === 'loop' && Math.abs(sim.theta - Math.PI) < 0.35;
    const mgX = atTop ? cx + 8 : cx;
    const nX = atTop ? cx - 8 : cx;
    const mgLen = clamp(sol.mg * fScale, 32, 52);
    drawTikzStealthArrow(ctx, mgX, cy, mgX, cy + mgLen, { color: tp.mg, lineWidth: 2.2, originDot: true });
    pushLabel(q, 'mg', mgX + 12, cy + mgLen + 2, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11.5, weight: '700', priority: 1 });

    if (sim.N > 0.25) {
      const nLen = clamp(sim.N * fScale, 20, 62);
      drawTikzStealthArrow(ctx, nX, cy, nX + sim.nx * nLen, cy - sim.ny * nLen, { color: tp.n, lineWidth: 2.2, originDot: true });
      pushLabel(q, 'N', nX + sim.nx * nLen - 12, cy - sim.ny * nLen, { tp, lPal, color: tp.n, align: 'right', fontSize: 11.5, weight: '700', priority: 1 });
    } else if (sim.phase === 'detached') {
      pushLabel(q, 'N = 0', cx - 14, cy - 16, { tp, lPal, color: tp.mg, align: 'right', fontSize: 11, weight: '700', priority: 1 });
    } else if (atTop) {
      pushLabel(q, 'N_top = 0', cx + 16, cy - 16, { tp, lPal, color: tp.n, align: 'left', fontSize: 11, weight: '700', priority: 1 });
    }
  }

  if (!hideHeader) {
    pushLabel(q, sol.detached ? `หลุดโค้งที่ ${sol.detachInfo?.thetaDeg.toFixed(1)}° (N = 0)` : `h0 = ${sol.hRatio.toFixed(2)}R • N = ${sim.N.toFixed(1)} N`, sRect.x + 14, sRect.y + 18, { tp, lPal, align: 'left', color: sol.detached ? tp.mg : tp.v, fontSize: compact ? 10 : 11.5 });
  }
  flushQueue(ctx, q, sRect, tp, lPal, compact);

  if (bottomH > 0) {
    drawCoasterNormalStrip(ctx, { x: rect.x + 52, y: sRect.y + sRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(52, bottomH - 28) }, sim, params, { isDark: tp.isDark, pal: lPal, compact });
  }
}

function drawDiagramMode4(ctx, rect, state, tp, lPal, { compact = false, hideBottomPanel = false, hideHeader = false } = {}) {
  const is4B = state.mode4SubView === '4B';
  const bottomH = is4B && !hideBottomPanel && rect.h >= 210 ? Math.min(110, Math.max(76, Math.round(rect.h * 0.25))) : 0;
  const sRect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h - bottomH };
  const q = [];
  const layers = state.layers || {};

  const params = {
    massKg: state.hoistMassKg ?? 50, pMaxW: state.hoistPMaxW ?? 1500,
    motorEffPct: state.motorEffPct ?? 80, angleDeg: state.hoistAngleDeg ?? 90, muK: state.hoistMuK ?? 0
  };
  const sim = evaluatePowerHoistAt(state.simTime4 ?? 0, params);
  const sol = sim.solution;
  const isVert = sol.angleDeg >= 89;

  // Vertically centered winch gantry rig
  const rigH = clamp(sRect.h * (tp.printWhite ? 0.68 : 0.58), 185, 320);
  const ceilY = sRect.y + (sRect.h - rigH) * 0.45;
  const floorY = ceilY + rigH;
  const pulleyX = sRect.x + sRect.w * (isVert ? 0.56 : 0.70);
  const pulleyR = tp.printWhite ? 18 : 16;

  drawTikzHatchedSurface(ctx, pulleyX - 46, ceilY, pulleyX + 46, ceilY, { side: 'above', color: tp.ink, hatchColor: tp.hatch, depth: 9, spacing: 8 });
  ctx.save();
  ctx.fillStyle = tp.blockFill; ctx.strokeStyle = tp.ink; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(pulleyX, ceilY + pulleyR, pulleyR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(pulleyX, ceilY + pulleyR, 4, 0, Math.PI * 2); ctx.fillStyle = tp.ink; ctx.fill();
  ctx.restore();

  // Circular Winch Drum Motor (NEVER a box labeled "M"!)
  const drumR = tp.printWhite ? 21 : 19;
  const motorX = sRect.x + sRect.w * (isVert ? 0.25 : 0.20);
  const motorY = floorY - drumR - 10;

  // Ground hatched plate under motor stand
  drawTikzHatchedSurface(ctx, motorX - 38, floorY, motorX + 38, floorY, { side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 9, spacing: 8 });
  // Trapezoidal support stand
  ctx.save();
  ctx.fillStyle = tp.blockFill; ctx.strokeStyle = tp.ink; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(motorX - 18, motorY);
  ctx.lineTo(motorX + 18, motorY);
  ctx.lineTo(motorX + 24, floorY);
  ctx.lineTo(motorX - 24, floorY);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Drum outer circle & axle hub
  ctx.fillStyle = tp.woodFill;
  ctx.beginPath(); ctx.arc(motorX, motorY, drumR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = tp.ink;
  ctx.beginPath(); ctx.arc(motorX, motorY, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Curved rotation arrow showing clockwise winding
  drawTikzAngleArc(ctx, motorX, motorY, drumR + 8, -Math.PI * 0.85, -Math.PI * 0.15, { color: tp.f, lineWidth: 1.5 });
  const aTip = -Math.PI * 0.85;
  drawTikzStealthArrow(
    ctx,
    motorX + Math.cos(aTip + 0.16) * (drumR + 8),
    motorY + Math.sin(aTip + 0.16) * (drumR + 8),
    motorX + Math.cos(aTip) * (drumR + 8),
    motorY + Math.sin(aTip) * (drumR + 8),
    { color: tp.f, lineWidth: 1.5, headLen: 7.5, headHalfW: 3 }
  );
  pushLabel(q, 'มอเตอร์ (P)', motorX, floorY + 22, { tp, lPal, color: tp.ink, fontSize: 10.5, weight: '700' });

  // Drive cable from top rim of winch drum to pulley rim
  ctx.save();
  ctx.strokeStyle = tp.ek; ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(motorX + drumR * 0.55, motorY - drumR * 0.82);
  ctx.lineTo(pulleyX - pulleyR * 0.72, ceilY + pulleyR * 0.36);
  ctx.stroke();
  ctx.restore();

  const pFrac = clamp(sim.sM / Math.max(1, sol.distM), 0, 1);
  let bx; let by; let cux; let cuy;
  if (isVert) {
    bx = pulleyX;
    by = floorY - 26 - pFrac * Math.max(40, floorY - ceilY - 102);
    cux = 0; cuy = -1;
    ctx.save();
    ctx.strokeStyle = tp.ek; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(pulleyX, ceilY + pulleyR * 2); ctx.lineTo(bx, by - 18); ctx.stroke();
    ctx.restore();
    drawTikzDimensionLine(ctx, bx + 48, by, bx + 48, floorY, { color: tp.p, tick: 4.5 });
    pushLabel(q, `h = ${sim.hM.toFixed(1)} m`, bx + 56, (by + floorY) * 0.5, { tp, lPal, color: tp.p, align: 'left', fontSize: 10 });
  } else {
    const a = sol.angleRad;
    const x0 = motorX + 58;
    drawTikzHatchedSurface(ctx, x0, floorY, pulleyX, floorY - (pulleyX - x0) * Math.tan(a), { side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 9, spacing: 8 });
    const dTotal = Math.hypot(pulleyX - x0, (pulleyX - x0) * Math.tan(a));
    cux = Math.cos(a); cuy = -Math.sin(a);
    bx = x0 + cux * (36 + pFrac * (dTotal - 94)) + Math.sin(a) * (-18);
    by = floorY + cuy * (36 + pFrac * (dTotal - 94)) + Math.cos(a) * (-18);
    ctx.save();
    ctx.strokeStyle = tp.ek; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(pulleyX, ceilY + pulleyR); ctx.stroke();
    ctx.restore();
  }

  drawTikzMassBlock(ctx, bx, by, 42, 34, { fill: tp.blockFill, stroke: tp.ink, lineWidth: 1.8 });
  pushLabel(q, 'm', bx, by + 1, { tp, lPal, fontSize: 12, weight: '700' });

  if (layers.showVelocityVec !== false && sim.vMs > 0.08) {
    const vLen = clamp(sim.vMs * 14, 20, 56);
    const vx0 = bx + 30;
    drawTikzStealthArrow(ctx, vx0, by, vx0 + cux * vLen, by + cuy * vLen, { color: tp.v, lineWidth: 2.1, originDot: true });
    pushLabel(q, `v = ${sim.vMs.toFixed(1)} m/s`, vx0 + 10, by + cuy * vLen * 0.5, { tp, lPal, color: tp.v, align: 'left', fontSize: 10 });
  }

  if (state.showFBD) {
    const tLen = 46;
    drawTikzStealthArrow(ctx, bx, by, bx + cux * tLen, by + cuy * tLen, { color: tp.t, lineWidth: 2.2, originDot: true });
    drawTikzStealthArrow(ctx, bx, by, bx, by + 42, { color: tp.mg, lineWidth: 2.1 });
    pushLabel(q, 'T', bx + cux * tLen - 14, by + cuy * tLen, { tp, lPal, color: tp.t, align: 'right', fontSize: 11.5, weight: '700' });
    pushLabel(q, 'mg', bx - 14, by + 42, { tp, lPal, color: tp.mg, align: 'right', fontSize: 11.5, weight: '700' });
  }

  if (!hideHeader) {
    pushLabel(q, `P = ${sim.pOutW.toFixed(0)} W • v_max = ${sol.vMax.toFixed(2)} m/s • η = ${sol.overallEffMaxPct.toFixed(1)}%`, sRect.x + 14, sRect.y + 18, { tp, lPal, align: 'left', color: tp.ek, fontSize: compact ? 10 : 11.5 });
  }
  flushQueue(ctx, q, sRect, tp, lPal, compact);

  if (bottomH > 0) {
    drawPowerVelocityGraph(ctx, { x: rect.x + 52, y: sRect.y + sRect.h + 12, w: Math.max(140, rect.w - 76), h: Math.max(52, bottomH - 28) }, sim, params, { isDark: tp.isDark, pal: lPal, compact });
  }
}

export function renderModeDiagram2D(ctx, rect, state, { isDark = true, compact = false, hideBottomPanel = false, hideHeader = false, transparentBg = false, printWhite = false, setScrubber = null } = {}) {
  const tp = getEffectivePalette(isDark, transparentBg, printWhite);
  const lPal = getCleanLabelColors(tp.isDark);
  const effHideHeader = printWhite ? true : hideHeader;

  ctx.save();
  if (printWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else if (!transparentBg) {
    ctx.fillStyle = tp.bg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  const mode = state.activeMode || 'mode1';
  if (mode === 'mode1') drawDiagramMode1(ctx, rect, state, tp, lPal, { compact, hideBottomPanel, hideHeader: effHideHeader, setScrubber });
  else if (mode === 'mode2') drawDiagramMode2(ctx, rect, state, tp, lPal, { compact, hideBottomPanel, hideHeader: effHideHeader });
  else if (mode === 'mode3') drawDiagramMode3(ctx, rect, state, tp, lPal, { compact, hideBottomPanel, hideHeader: effHideHeader });
  else drawDiagramMode4(ctx, rect, state, tp, lPal, { compact, hideBottomPanel, hideHeader: effHideHeader });

  ctx.restore();
}
