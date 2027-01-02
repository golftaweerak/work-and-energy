/**
 * Work & Energy 3D Lab — Main App Controller
 * Zero-Idle-GPU on-demand rAF, Retina 1:1 DPR WebGL2 + TikZ 2D + Compare + FBD,
 * 8 Auto-Checked Missions, 10 Quick Scenarios, Interactive 1B F(x) Scrubber,
 * Print-Ready 2x Transparent Diagram PNG Export, Split 50:50 & Offline PWA.
 */

import { solveConstantWork, evaluateWorkTimeline, evaluateVariableTimeline } from './core/physics-work.js?v=38';
import { solveSpringIncline, evaluateSpringInclineAt } from './core/physics-spring-incline.js?v=38';
import { COASTER_PRESETS, solveCoasterTrack, evaluateCoasterAt } from './core/physics-coaster.js?v=38';
import { HOIST_PRESETS, solvePowerHoist, evaluatePowerHoistAt } from './core/physics-power.js?v=38';
import { QUICK_SCENARIOS, WE_BRIDGE_SCHEMA, getActiveParamSubview, computeDynamicMechanismSummary } from './core/scenarios.js?v=38';
import { LAB_MISSIONS, GLOSSARY_TERMS, canUnlockMissionSolve, evaluateMission } from './core/missions.js?v=38';
import { renderOfflineStaticMath, renderOfflineMixedHtml, renderOfflineTexToHtml } from './core/math-render.js?v=38';
import { drawStaticBackdrop, getDefaultPhysicsLayers } from '../share/realworld/physics-lab-core.js?v=13';
import { G_DEFAULT } from '../share/realworld/physics-solvers.js?v=13';
import { parseSimBridgeParams } from '../share/sim-bridge.js?v=13';
import { attachSharedLabControls, initPhysicsGoldenUx, syncCameraHintTip } from '../share/physics-lab-shell.js?v=13';
import { applyExternalThemeSync, syncRangeSliderFills } from '../share/aurora-sidebar.js?v=13';
import {
  registerLabMissions,
  recordMissionComplete,
  markMissionAssisted,
  clearMissionAssisted,
  isMissionAssisted,
  recordSimInteract,
  bindSimInteractListeners
} from '../share/sim-gamification.js?v=13';
import { renderMode1Work, getLastWorkScrubberRect, drawVariableForceGraph } from './render/mode1-work.js?v=38';
import { renderMode2SpringIncline, drawSpringEnergyStrip } from './render/mode2-spring-incline.js?v=38';
import { renderMode3Coaster, drawCoasterNormalStrip } from './render/mode3-coaster.js?v=38';
import { renderMode4Power, drawPowerVelocityGraph } from './render/mode4-power.js?v=38';
import { renderModeDiagram2D } from './render/diagram-2d.js?v=38';
import { renderMiniChart } from './render/mini-chart.js?v=38';
import { renderLiveCharts } from './render/charts.js?v=38';
import { disposeWorkEnergyLab3D } from './render/pbr-lab-engine.js?v=38';
import { resetCanvasOverlayRects, drawCleanLabel, getCleanLabelColors } from '../share/canvas-labels.js?v=13';

const TIP_KEY = 'we_tip_dismissed_v1';
const MISSIONS_DONE_KEY = 'we_missions_done_v1';
const LAB_KEY = 'work-and-energy';
const SPEEDS = [0.25, 0.5, 1, 2];

const SUB_VIEWS = {
  mode1: [
    { key: '1A', label: 'ลากกล่องทำมุม θ' },
    { key: '1B', label: 'กราฟ F(x) ซิงก์ระยะ' }
  ],
  mode2: [
    { key: '2A', label: 'ปืนสปริงพื้นเอียง' },
    { key: '2B', label: 'พลังงาน vs ความร้อน' }
  ],
  mode3: [
    { key: '3A', label: 'ห่วงวิกฤต 2.5R' },
    { key: '3B', label: 'กราฟแรงแนวฉาก N' }
  ],
  mode4: [
    { key: '4A', label: 'มอเตอร์กว้าน' },
    { key: '4B', label: 'กราฟ P-t & ความเร็วปลาย' }
  ]
};

const DEFAULT_STATE = {
  activeMode: 'mode1',
  mode1SubView: '1A',
  mode2SubView: '2A',
  mode3SubView: '3A',
  mode4SubView: '4A',
  // Mode 1
  massKg: 5.0,
  pullForceN: 40,
  pullAngleDeg: 30,
  muK: 0.30,
  initialSpeedMs: 0,
  distanceM: 8.0,
  workProgress: 0.35,
  varProfile: 'spring',
  varPeakForceN: 80,
  varX: 4.0,
  // Mode 2
  massKg2: 2.0,
  springK: 300,
  springX0: 0.65,
  inclineDeg: 30,
  muK2: 0.20,
  simTime2: 0.22,
  // Mode 3
  coasterR: 2.0,
  coasterHRatio: 2.5,
  coasterMassKg: 2.0,
  coasterMuK: 0,
  simTime3: 1.35,
  // Mode 4
  hoistMassKg: 50,
  hoistPMaxW: 1500,
  motorEffPct: 80,
  hoistAngleDeg: 90,
  hoistMuK: 0,
  simTime4: 1.6,
  // Controls
  g: G_DEFAULT,
  playing: false,
  speedIdx: 2,
  splitActive: false,
  viewMode: '3d', // '3d' | 'diagram' | 'compare'
  showFBD: false,
  layers: {
    showVelocityVec: true,
    showForceVec: true,
    showSecondaryLabels: true,
    showMechBar: true
  }
};

function defaultCams() {
  return {
    mode1: { yawDeg: -14, pitchDeg: 18, zoom: 1.0 },
    mode2: { yawDeg: -10, pitchDeg: 16, zoom: 1.0 },
    mode3: { yawDeg: -8, pitchDeg: 12, zoom: 1.0 },
    mode4: { yawDeg: -14, pitchDeg: 15, zoom: 1.0 }
  };
}

function isDarkMode() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
}

function syncThemeMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkMode() ? '#060b19' : '#eef2f9');
}

export function initWorkAndEnergyApp({ initAuroraSidebar, toggleColorMode }) {
  if (document.documentElement.getAttribute('data-theme') === 'night-vision') {
    document.documentElement.removeAttribute('data-theme');
  }

  const state = structuredClone(DEFAULT_STATE);
  Object.assign(state.layers, getDefaultPhysicsLayers(window.innerWidth, window.innerHeight));
  const parsedBridge = parseSimBridgeParams(window.location.search, { ...WE_BRIDGE_SCHEMA, speeds: SPEEDS });
  const isEmbed = parsedBridge.isEmbed;
  if (parsedBridge.meta.preset) {
    const sc = QUICK_SCENARIOS.find((x) => x.id === parsedBridge.meta.preset);
    if (sc?.patch) {
      Object.assign(state, sc.patch);
      if (sc.patch.activeMode === 'mode2' && sc.patch.muK !== undefined) {
        state.muK2 = sc.patch.muK;
      }
    }
  }
  Object.assign(state, parsedBridge.patch);
  if (parsedBridge.meta.mechOverride !== null) state.layers.showMechBar = parsedBridge.meta.mechOverride;
  else if (state.viewMode === 'compare') state.layers.showMechBar = false;
  const cams = defaultCams();

  let activeMissionId = null;
  let missionAttempts = 0;
  let missionHintViewed = false;
  let missionSolvedExplain = '';
  let completedMissions = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(MISSIONS_DONE_KEY) || '[]');
    if (Array.isArray(saved)) completedMissions = new Set(saved);
  } catch { /* ignore */ }
  const saveMissions = () => {
    try { localStorage.setItem(MISSIONS_DONE_KEY, JSON.stringify([...completedMissions])); } catch { /* ignore */ }
  };

  initAuroraSidebar?.({
    sidebarId: 'controlSidebar',
    toggleBtnId: 'ggSidebarToggleBtn',
    closeBtnId: 'ggSidebarCloseBtn',
    defaultOpenDesktop: !isEmbed,
    currentLab: 'work-and-energy'
  });

  registerLabMissions(LAB_KEY, LAB_MISSIONS.length);
  bindSimInteractListeners(LAB_KEY);

  const goldenUx = initPhysicsGoldenUx({
    storageKey: 'we_show_all_params_v1',
    glossaryTerms: GLOSSARY_TERMS,
    sidebarId: 'controlSidebar',
    popoverId: 'weTermPopover',
    showAllId: 'chkShowAllParams',
    chartsSheetBtnId: 'weChartsSheetBtn',
    onBeforeOpenSheet: () => {
      if (quickBarOpen) {
        quickBarOpen = false;
        renderQuickControls();
      }
    }
  });

  // Render glossary formulaLatex in capture phase BEFORE initPhysicsGoldenUx positions popover
  const weTermFormulaEl = document.querySelector('#weTermPopover .pl-term-popover-formula');
  const syncWeTermFormula = (e) => {
    if (!weTermFormulaEl) return;
    if ((e.type === 'pointerover' || e.type === 'focusin') && document.querySelector('[data-term].is-pinned')) return;
    const trig = e.target?.closest?.('[data-term]');
    if (!trig) return;
    const entry = GLOSSARY_TERMS[trig.getAttribute('data-term')];
    if (entry?.formulaLatex) {
      weTermFormulaEl.innerHTML = renderOfflineTexToHtml(entry.formulaLatex, false);
      weTermFormulaEl.hidden = false;
    } else {
      weTermFormulaEl.textContent = '';
      weTermFormulaEl.hidden = true;
    }
  };
  document.addEventListener('pointerover', syncWeTermFormula, true);
  document.addEventListener('focusin', syncWeTermFormula, true);
  document.addEventListener('click', syncWeTermFormula, true);

  const syncAdvancedBadgesFromState = () => {
    goldenUx.syncAdvancedBadges({
      '1A': Math.abs(state.muK - DEFAULT_STATE.muK) > 1e-4 ? 1 : 0,
      '2': (Math.abs(state.inclineDeg - DEFAULT_STATE.inclineDeg) > 1e-4 ? 1 : 0)
        + (Math.abs(state.muK2 - DEFAULT_STATE.muK2) > 1e-4 ? 1 : 0),
      '3': Math.abs(state.coasterMuK - DEFAULT_STATE.coasterMuK) > 1e-4 ? 1 : 0,
      '4': Math.abs(state.motorEffPct - DEFAULT_STATE.motorEffPct) > 1e-4 ? 1 : 0
    });
  };

  const expandTouchedAdvanced = (patch = {}) => {
    const diff = (k) => k in patch && Math.abs(Number(patch[k]) - Number(DEFAULT_STATE[k])) > 1e-4;
    if (diff('muK')) goldenUx.expandAdvancedFor('1A');
    if (diff('inclineDeg') || diff('muK2')) goldenUx.expandAdvancedFor('2');
    if (diff('coasterMuK')) goldenUx.expandAdvancedFor('3');
    if (diff('motorEffPct')) goldenUx.expandAdvancedFor('4');
  };

  const recordMissionAttempt = () => {
    if (!activeMissionId) return;
    missionAttempts += 1;
    const solveBtn = document.getElementById('weMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  };
  if (parsedBridge.meta.theme || parsedBridge.meta.shop) {
    applyExternalThemeSync({ colorMode: parsedBridge.meta.theme, shopTheme: parsedBridge.meta.shop });
  }
  syncThemeMeta();
  if (parsedBridge.meta.lock) {
    const svb = document.getElementById('weSubViewBar');
    if (svb) svb.hidden = true;
  }

  const canvas = document.getElementById('weCanvas');
  const ctx = canvas?.getContext('2d');
  const panelStage = document.getElementById('panelStage');
  const panelCharts = document.getElementById('panelCharts');
  const mechBar = document.getElementById('weMechanismBar');
  const mechToggleBtn = document.getElementById('weMechToggleBtn');
  const missionHud = document.getElementById('weMissionHud');
  const tipEl = document.getElementById('weFirstTimeTip');
  const displayPop = document.getElementById('weDisplayPopover');
  const displayBtn = document.getElementById('weDisplayBtn');
  const splitBtn = document.getElementById('weSplitBtn');
  const playBtn = document.getElementById('wePlayBtn');
  const speedBtn = document.getElementById('weSpeedBtn');
  const dockStatus = document.getElementById('weDockStatus');
  const quickWrap = document.getElementById('weQuickWrap');
  const quickBar = document.getElementById('weQuickBar');
  const quickToggleBtn = document.getElementById('weQuickToggleBtn');
  const miniCard = document.getElementById('weMiniChartCard');
  const miniCanvas = document.getElementById('weMiniChartCanvas');
  const miniCollapseBtn = document.getElementById('weMiniCollapseBtn');
  const fbdBtn = document.getElementById('weFbdBtn');
  const exportPngBtn = document.getElementById('btnExportDiagramPng');
  const chartsParamSwitch = document.getElementById('weChartsParamSwitch');
  const chartsParamWrap = document.getElementById('weChartsParamWrap');
  let sharedShell = null;
  let dragMode = null;
  let fellBackToDiagram = false;

  const syncGravityUi = () => {
    const gVal = Number(state.g);
    document.querySelectorAll('[data-gravity-opt]').forEach((b) => {
      const active = Math.abs(gVal - Number(b.getAttribute('data-gravity-opt'))) < 0.02;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };
  const syncTouchPolicy = () => {
    sharedShell?.applyTouchPolicyToCanvas?.(canvas, dragMode);
  };

  let quickBarOpen = false;
  let miniView = 'bars';
  let miniCollapsed = window.innerWidth < 1100 || state.viewMode === 'compare';
  let chartsParamGroup = '1A';
  let diagramScrubberRect = null;
  let last3dPaneRect = null;
  let lastFormulaTex = null;
  let lastBodyKey = null;
  let lastHudSyncTs = 0;
  let metrics = { width: 0, height: 0, dpr: 1, topSafe: 54, bottomSafe: 64 };
  const invalidateMetrics = () => { metrics.width = 0; };

  function currentCam() {
    return cams[state.activeMode] || cams.mode1;
  }

  function syncViewModeUi() {
    document.querySelectorAll('[data-view-mode]').forEach((b) => {
      const act = !b.disabled && b.getAttribute('data-view-mode') === state.viewMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    if (fbdBtn) {
      fbdBtn.classList.toggle('is-active', Boolean(state.showFBD));
      fbdBtn.setAttribute('aria-pressed', String(Boolean(state.showFBD)));
    }
    const cFbd = document.getElementById('chkShowFbd');
    const pFbd = document.getElementById('popShowFbd');
    if (cFbd) cFbd.checked = Boolean(state.showFBD);
    if (pFbd) pFbd.checked = Boolean(state.showFBD);
    if (exportPngBtn) exportPngBtn.hidden = state.viewMode === '3d';
    syncTouchPolicy();
    syncCameraHintTip({ state, fellBack: fellBackToDiagram });
  }

  function syncMiniChartUi() {
    if (!miniCard) return;
    const sv = getActiveParamSubview(state);
    const hasBottomStrip = sv === '1B' || sv === '2B' || sv === '3B' || sv === '4B';
    miniCard.hidden = state.activeMode === 'charts';
    const effCollapsed = miniCollapsed || hasBottomStrip || state.splitActive;
    miniCard.classList.toggle('is-collapsed', effCollapsed);
    if (splitBtn) {
      splitBtn.textContent = state.splitActive ? 'ย่อ' : 'ขยาย';
      splitBtn.setAttribute('aria-pressed', String(state.splitActive));
    }
    if (miniCollapseBtn) {
      miniCollapseBtn.textContent = effCollapsed ? 'กราฟ' : 'พับ';
      miniCollapseBtn.setAttribute('aria-expanded', String(!effCollapsed));
    }
    document.querySelectorAll('.pl-mini-tab').forEach((tab) => {
      const act = tab.getAttribute('data-mini-view') === miniView;
      tab.classList.toggle('is-active', act);
      tab.setAttribute('aria-selected', String(act));
    });
  }

  function syncMechToggleBtn() {
    if (!mechToggleBtn) return;
    const isVisible = Boolean(
      mechBar && !mechBar.hidden && state.activeMode !== 'charts' &&
      (window.innerWidth >= 1100 || mechBar.classList.contains('is-user-shown'))
    );
    mechToggleBtn.classList.toggle('is-active', isVisible);
    mechToggleBtn.setAttribute('aria-pressed', String(isVisible));
  }

  function setMechBarVisible(show) {
    state.layers.showMechBar = show;
    if (mechBar) {
      mechBar.hidden = !show;
      if (window.innerWidth < 1100) mechBar.classList.toggle('is-user-shown', show);
      else mechBar.classList.remove('is-user-shown');
    }
    const chk = document.getElementById('chkShowMechBar');
    const pop = document.getElementById('popShowMechBar');
    if (chk) chk.checked = show;
    if (pop) pop.checked = show;
    syncMechToggleBtn();
    invalidateMetrics();
  }

  function ensureMetrics() {
    if (!canvas) return metrics;
    if (metrics.width > 0 && metrics.height > 0) return metrics;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, isEmbed ? 1.5 : 2);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    metrics.width = w;
    metrics.height = h;
    metrics.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const topEl = document.querySelector('.pl-stage-top');
    let topH = topEl ? Math.round(topEl.getBoundingClientRect().height + 14) : 54;
    const fbNotice = document.getElementById('plWebglFallbackNotice');
    if (fbNotice && !fbNotice.hidden) {
      const fbBot = fbNotice.getBoundingClientRect().bottom - (panelStage ? panelStage.getBoundingClientRect().top : 0);
      topH = Math.max(topH, Math.ceil(fbBot) + 8);
    }
    metrics.topSafe = Math.max(48, topH);
    if (window.innerWidth <= 1099 && window.innerHeight >= 541 && document.body.classList.contains('gg-sidebar-open')) {
      metrics.bottomSafe = 8;
    } else {
      const dockEl = document.getElementById('weControlDock');
      const dockTop = dockEl ? dockEl.getBoundingClientRect().top : window.innerHeight - 58;
      const stageBot = panelStage ? panelStage.getBoundingClientRect().bottom : window.innerHeight;
      let bottomSafe = Math.max(58, Math.round(stageBot - dockTop) + 8);
      if (missionHud && !missionHud.hidden) {
        const mRect = missionHud.getBoundingClientRect();
        if (mRect.height > 0) {
          bottomSafe = Math.max(bottomSafe, Math.min(Math.round(h * 0.42), Math.ceil(stageBot - mRect.top) + 12));
        }
      }
      metrics.bottomSafe = bottomSafe;
    }
    return metrics;
  }

  function drawCurrent() {
    resetCanvasOverlayRects();
    if (!ctx || state.activeMode === 'charts') {
      if (state.activeMode === 'charts') renderLiveCharts({ ...state, chartsParamGroup }, isDarkMode());
      return;
    }
    const m = ensureMetrics();
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const isDark = isDarkMode();
    const pal = getCleanLabelColors(isDark);
    drawStaticBackdrop(ctx, m.width, m.height, isDark);

    const rect = {
      x: 0, y: m.topSafe, w: m.width,
      h: Math.max(120, m.height - m.topSafe - m.bottomSafe)
    };

    const render3DInto = (targetRect, opts = {}) => {
      const cam = currentCam();
      ctx.save();
      ctx.beginPath();
      ctx.rect(targetRect.x, targetRect.y, targetRect.w, targetRect.h);
      ctx.clip();
      let res = null;
      if (state.activeMode === 'mode1') res = renderMode1Work(ctx, targetRect, state, cam, { isDark, ...opts });
      else if (state.activeMode === 'mode2') res = renderMode2SpringIncline(ctx, targetRect, state, cam, { isDark, ...opts });
      else if (state.activeMode === 'mode3') res = renderMode3Coaster(ctx, targetRect, state, cam, { isDark, ...opts });
      else res = renderMode4Power(ctx, targetRect, state, cam, { isDark, ...opts });
      if (res && res.fellBack) {
        fellBackToDiagram = true;
        sharedShell?.handleWebGLFallback?.(true);
        const miniReserve = (state.activeMode === 'mode2' && miniCard && !miniCard.hidden && !miniCard.classList.contains('is-collapsed') && targetRect.w >= 720)
          ? Math.round(miniCard.getBoundingClientRect().width + 18)
          : 0;
        renderModeDiagram2D(ctx, targetRect, state, {
          isDark, compact: targetRect.w < 540, ...opts,
          rightReserve: miniReserve,
          setScrubber: (sr) => { diagramScrubberRect = sr; }
        });
      }
      ctx.restore();
    };

    diagramScrubberRect = null;
    last3dPaneRect = null;
    fellBackToDiagram = false;

    if (state.viewMode === 'diagram') {
      const miniReserve = (state.activeMode === 'mode2' && miniCard && !miniCard.hidden && !miniCard.classList.contains('is-collapsed') && rect.w >= 720)
        ? Math.round(miniCard.getBoundingClientRect().width + 18)
        : 0;
      renderModeDiagram2D(ctx, rect, state, {
        isDark, compact: rect.w < 540,
        rightReserve: miniReserve,
        setScrubber: (sr) => { diagramScrubberRect = sr; }
      });
    } else if (state.viewMode === 'compare') {
      const sv = getActiveParamSubview(state);
      const hasSharedBottom = sv === '1B' || sv === '2B' || sv === '3B' || sv === '4B';
      const bottomH = hasSharedBottom ? Math.min(130, Math.max(88, Math.round(rect.h * 0.25))) : 0;
      const panesRect = bottomH > 0 ? { x: rect.x, y: rect.y, w: rect.w, h: Math.max(120, rect.h - bottomH - 8) } : rect;
      const sideBySide = panesRect.w >= 768;
      const r3d = sideBySide
        ? { x: panesRect.x, y: panesRect.y, w: Math.floor(panesRect.w * 0.5), h: panesRect.h }
        : { x: panesRect.x, y: panesRect.y, w: panesRect.w, h: Math.floor(panesRect.h * 0.5) };
      const rDiag = sideBySide
        ? { x: panesRect.x + Math.floor(panesRect.w * 0.5), y: panesRect.y, w: Math.ceil(panesRect.w * 0.5), h: panesRect.h }
        : { x: panesRect.x, y: panesRect.y + Math.floor(panesRect.h * 0.5), w: panesRect.w, h: Math.ceil(panesRect.h * 0.5) };
      last3dPaneRect = r3d;

      render3DInto(r3d, { hideBottomPanel: hasSharedBottom, compact: true });
      renderModeDiagram2D(ctx, rDiag, state, { isDark, compact: true, hideBottomPanel: hasSharedBottom, hideHeader: true });

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (sideBySide) { ctx.moveTo(rDiag.x, panesRect.y); ctx.lineTo(rDiag.x, panesRect.y + panesRect.h); }
      else { ctx.moveTo(panesRect.x, rDiag.y); ctx.lineTo(panesRect.x + panesRect.w, rDiag.y); }
      ctx.stroke();
      ctx.restore();

      drawCleanLabel(ctx, 'จำลอง', r3d.x + r3d.w - 14, r3d.y + r3d.h - 14, r3d, { isDark, align: 'right', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal });
      drawCleanLabel(ctx, 'Diagram', rDiag.x + 14, rDiag.y + rDiag.h - 14, rDiag, { isDark, align: 'left', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal });

      if (hasSharedBottom) {
        const bRect = { x: rect.x + 56, y: panesRect.y + panesRect.h + 10, w: Math.max(140, rect.w - 84), h: Math.max(58, bottomH - 32) };
        if (sv === '1B') {
          const vp = { varProfile: state.varProfile, distanceM: state.distanceM, varPeakForceN: state.varPeakForceN, massKg: state.massKg, initialSpeedMs: state.initialSpeedMs, g: state.g };
          diagramScrubberRect = drawVariableForceGraph(ctx, bRect, vp, evaluateVariableTimeline(state.varX, vp), { isDark, pal, compact: rect.w < 540 });
        } else if (sv === '2B') {
          const p2 = { massKg: state.massKg2, springK: state.springK, springX0: state.springX0, inclineDeg: state.inclineDeg, muK: state.muK2, g: state.g };
          drawSpringEnergyStrip(ctx, bRect, evaluateSpringInclineAt(state.simTime2, p2), p2, { isDark, pal, compact: rect.w < 540 });
        } else if (sv === '3B') {
          const p3 = { radiusM: state.coasterR, hRatio: state.coasterHRatio, massKg: state.coasterMassKg, muK: state.coasterMuK, g: state.g };
          drawCoasterNormalStrip(ctx, bRect, evaluateCoasterAt(state.simTime3, p3), p3, { isDark, pal, compact: rect.w < 540 });
        } else if (sv === '4B') {
          const p4 = { massKg: state.hoistMassKg, pMaxW: state.hoistPMaxW, motorEffPct: state.motorEffPct, angleDeg: state.hoistAngleDeg, muK: state.hoistMuK, g: state.g };
          drawPowerVelocityGraph(ctx, bRect, evaluatePowerHoistAt(state.simTime4, p4), p4, { isDark, pal, compact: rect.w < 540 });
        }
      }
    } else {
      last3dPaneRect = rect;
      render3DInto(rect);
    }

    if (state.splitActive && panelCharts && !panelCharts.hidden) {
      renderLiveCharts(state, isDark);
    }
    if (miniCard && !miniCard.hidden && !miniCard.classList.contains('is-collapsed') && miniCanvas) {
      renderMiniChart(miniCanvas, state, { view: miniView, isDark });
    }
  }

  function renderSubViewBar() {
    const bar = document.getElementById('weSubViewBar');
    if (!bar) return;
    const list = SUB_VIEWS[state.activeMode] || [];
    bar.hidden = list.length === 0;
    const activeKey = getActiveParamSubview(state);
    bar.innerHTML = '';
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-chip-btn${activeKey === item.key ? ' is-active' : ''}`;
      btn.setAttribute('data-subview', item.key);
      btn.setAttribute('aria-pressed', String(activeKey === item.key));
      btn.textContent = (state.viewMode === 'diagram' || fellBackToDiagram)
        ? item.label.replace(/\s*3D$/i, '')
        : item.label;
      btn.addEventListener('click', () => {
        if (state.activeMode === 'mode1') state.mode1SubView = item.key;
        else if (state.activeMode === 'mode2') state.mode2SubView = item.key;
        else if (state.activeMode === 'mode3') state.mode3SubView = item.key;
        else if (state.activeMode === 'mode4') state.mode4SubView = item.key;
        syncSidebarParamGroups();
        renderSubViewBar();
        renderQuickControls();
        syncMiniChartUi();
        invalidateMetrics();
        updateHudAndReadouts();
        drawCurrent();
      });
      bar.appendChild(btn);
    });
    invalidateMetrics();
  }

  function syncChartsCardHighlight() {
    const g = chartsParamGroup || '1A';
    const isOpen = g === '1A' || g === '1B' || g === '4A' || g === '4B' || g === '4';
    const titleEl = document.getElementById('weChartConservationTitle');
    const formEl = document.getElementById('weChartConservationFormula');
    const subEl = document.getElementById('weChartConservationSub');
    if (titleEl) {
      titleEl.textContent = isOpen
        ? 'การถ่ายโอนงานสู่พลังงานสะสม (ระบบเปิด)'
        : 'อนุรักษ์พลังงานกลและงานความเสียดทาน';
    }
    if (formEl) {
      formEl.innerHTML = isOpen
        ? renderOfflineTexToHtml('W_{\\mathrm{in}} \\to E_k + E_p + E_{\\mathrm{th}}', false) + ' (หน่วย: J)'
        : renderOfflineTexToHtml('E_k + E_p + E_s + E_{\\mathrm{th}} = E_{\\mathrm{total}}', false);
    }
    if (subEl) {
      subEl.innerHTML = isOpen
        ? 'ระบบเปิดที่มีแรงหรือมอเตอร์ภายนอกกระทำต่อเนื่อง แสดงพลังงานเป็นจูล (J) รวมลงตัว'
        : 'ระบบปิดเทียบกับเส้นประพลังงานตั้งต้น E<sub>total</sub> (100%)';
    }
    const focusCanvasId = (g === '1A' || g === '1B') ? 'weChartWorkAngle'
      : (g === '2A' || g === '2B' || g === '2') ? 'weChartSpringIncline'
        : (g === '3A' || g === '3B' || g === '3') ? 'weChartCoaster'
          : 'weChartPower';
    document.querySelectorAll('#panelCharts .pl-chart-card').forEach((card) => {
      card.classList.toggle('is-chart-focus', Boolean(card.querySelector(`#${focusCanvasId}`)));
    });
  }

  function syncSidebarParamGroups() {
    const isCharts = state.activeMode === 'charts';
    if (chartsParamSwitch) chartsParamSwitch.hidden = !isCharts;
    if (chartsParamWrap) chartsParamWrap.hidden = !isCharts;
    document.body.classList.toggle('is-charts-mode', isCharts);
    const sv = isCharts ? chartsParamGroup : getActiveParamSubview(state);
    document.querySelectorAll('[data-chart-param]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-chart-param') === chartsParamGroup);
    });
    document.querySelectorAll('.pl-subview-group').forEach((grp) => {
      const tag = grp.getAttribute('data-param-subview');
      let show = false;
      if (tag === '1A' && sv === '1A') show = true;
      else if (tag === '1B' && sv === '1B') show = true;
      else if (tag === '2' && (sv === '2A' || sv === '2B')) show = true;
      else if (tag === '3' && (sv === '3A' || sv === '3B')) show = true;
      else if (tag === '4' && (sv === '4A' || sv === '4B')) show = true;
      grp.hidden = !show;
    });
    syncChartsCardHighlight();
  }

  function syncControlsFromState() {
    const setRange = (id, val, text) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
      const valEl = document.getElementById(`${id}Val`);
      if (valEl) valEl.textContent = text;
    };
    setRange('slMassKg', state.massKg, `${Number(state.massKg).toFixed(1)} kg`);
    setRange('slPullForce', state.pullForceN, `${Number(state.pullForceN).toFixed(0)} N`);
    setRange('slPullAngle', state.pullAngleDeg, `${Number(state.pullAngleDeg).toFixed(0)}°`);
    setRange('slMuK', state.muK, Number(state.muK).toFixed(2));
    setRange('slVarPeak', state.varPeakForceN, `${Number(state.varPeakForceN).toFixed(0)} N`);
    setRange('slVarX', state.varX, `${Number(state.varX).toFixed(1)} m`);
    document.querySelectorAll('[data-var-profile]').forEach((b) => {
      const act = b.getAttribute('data-var-profile') === state.varProfile;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    setRange('slSpringK', state.springK, `${Number(state.springK).toFixed(0)} N/m`);
    setRange('slSpringX0', state.springX0, `${Number(state.springX0).toFixed(2)} m`);
    setRange('slInclineDeg', state.inclineDeg, `${Number(state.inclineDeg).toFixed(0)}°`);
    setRange('slMuK2', state.muK2, Number(state.muK2).toFixed(2));

    setRange('slCoasterH', state.coasterHRatio, `${Number(state.coasterHRatio).toFixed(2)} R`);
    setRange('slCoasterMu', state.coasterMuK, Number(state.coasterMuK).toFixed(2));
    document.querySelectorAll('[data-coaster-preset]').forEach((b) => {
      const p = COASTER_PRESETS[b.getAttribute('data-coaster-preset')];
      const act = Boolean(p && Math.abs(p.hRatio - state.coasterHRatio) < 0.03 && Math.abs(p.muK - state.coasterMuK) < 0.005);
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    setRange('slHoistPMax', state.hoistPMaxW, `${Number(state.hoistPMaxW).toLocaleString()} W`);
    setRange('slHoistMass', state.hoistMassKg, `${Number(state.hoistMassKg).toFixed(0)} kg`);
    setRange('slMotorEff', state.motorEffPct, `${Number(state.motorEffPct).toFixed(0)}%`);
    document.querySelectorAll('[data-hoist-preset]').forEach((b) => {
      const p = HOIST_PRESETS[b.getAttribute('data-hoist-preset')];
      const act = Boolean(p && Math.abs(p.angleDeg - state.hoistAngleDeg) < 1 && Math.abs(p.muK - state.hoistMuK) < 0.01);
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    syncAdvancedBadgesFromState();

    const syncChk = (idA, idB, val) => {
      const a = document.getElementById(idA);
      const b = document.getElementById(idB);
      if (a) a.checked = val;
      if (b) b.checked = val;
    };
    syncChk('chkShowVel', 'popShowVel', state.layers.showVelocityVec);
    syncChk('chkShowForce', 'popShowForce', state.layers.showForceVec);
    syncChk('chkShowSecondary', 'popShowSecondary', state.layers.showSecondaryLabels);
    syncChk('chkShowMechBar', 'popShowMechBar', state.layers.showMechBar);

    if (speedBtn) speedBtn.textContent = `${SPEEDS[state.speedIdx]}×`;
    playBtn?.classList.toggle('is-playing', state.playing);
    syncRangeSliderFills(document);
  }

  const formatQuickVal = (k, val) => {
    const n = Number(val);
    if (k === 'pullAngleDeg' || k === 'inclineDeg' || k === 'hoistAngleDeg') return `${n.toFixed(0)}°`;
    if (k === 'muK' || k === 'muK2' || k === 'coasterMuK') return n.toFixed(2);
    if (k === 'springX0') return `${n.toFixed(2)} m`;
    if (k === 'coasterHRatio') return `${n.toFixed(2)} R`;
    if (k === 'motorEffPct') return `${n.toFixed(0)}%`;
    if (k === 'varX') return `${n.toFixed(1)} m`;
    if (k === 'hoistPMaxW') return `${n.toLocaleString()} W`;
    if (k === 'pullForceN' || k === 'varPeakForceN') return `${n.toFixed(0)} N`;
    if (k === 'springK') return `${n.toFixed(0)} N/m`;
    return String(val);
  };

  function renderQuickControls() {
    if (!quickWrap || !quickBar) return;
    const isNarrow = window.innerWidth < 1100;
    const show = isNarrow && quickBarOpen && state.activeMode !== 'charts';
    const wasOpen = Boolean(panelStage?.classList.contains('pl-quick-open'));
    quickWrap.hidden = !show;
    panelStage?.classList.toggle('pl-quick-open', show);
    if (wasOpen !== show) invalidateMetrics();
    quickToggleBtn?.setAttribute('aria-expanded', String(show));
    if (!show) return;

    const sv = getActiveParamSubview(state);
    const slider = (key, label, min, max, step, val) => (
      `<div class="pl-quick-slider"><label for="qq_${key}">${label}</label>` +
      `<input id="qq_${key}" type="range" data-qq-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}">` +
      `<span class="pl-quick-val" id="qqv_${key}">${formatQuickVal(key, val)}</span></div>`
    );

    let html = '';
    if (sv === '1A') {
      html = slider('pullAngleDeg', 'มุมดึง θ', 0, 80, 1, state.pullAngleDeg) +
        slider('pullForceN', 'แรง F', 5, 120, 1, state.pullForceN) +
        slider('muK', 'μ<sub>k</sub>', 0, 0.8, 0.05, state.muK);
    } else if (sv === '1B') {
      html = slider('varX', 'ตำแหน่ง x', 0, 8, 0.1, state.varX) +
        slider('varPeakForceN', 'F<sub>max</sub>', 20, 150, 5, state.varPeakForceN);
    } else if (sv === '2A' || sv === '2B') {
      html = slider('springX0', 'อัดสปริง x<sub>0</sub>', 0.2, 1.1, 0.05, state.springX0) +
        slider('inclineDeg', 'มุมเอียง α', 10, 55, 1, state.inclineDeg) +
        slider('muK2', 'μ<sub>k</sub>', 0, 0.75, 0.05, state.muK2);
    } else if (sv === '3A' || sv === '3B') {
      const isC = (key) => {
        const p = COASTER_PRESETS[key];
        return Boolean(p && Math.abs(p.hRatio - state.coasterHRatio) < 0.03 && Math.abs(p.muK - state.coasterMuK) < 0.005);
      };
      html = `<div class="pl-quick-row">` +
        `<button type="button" class="pl-quick-btn${isC('below-critical') ? ' is-active' : ''}" aria-pressed="${isC('below-critical')}" data-qq-coaster="below-critical">2.0R หลุด</button>` +
        `<button type="button" class="pl-quick-btn${isC('critical') ? ' is-active' : ''}" aria-pressed="${isC('critical')}" data-qq-coaster="critical">2.5R วิกฤต</button>` +
        `<button type="button" class="pl-quick-btn${isC('safe') ? ' is-active' : ''}" aria-pressed="${isC('safe')}" data-qq-coaster="safe">3.2R ปลอดภัย</button>` +
        `</div>` +
        slider('coasterHRatio', 'h<sub>0</sub>/R', 1.2, 3.8, 0.05, state.coasterHRatio);
    } else {
      html = slider('hoistPMaxW', 'P<sub>in</sub>', 500, 4000, 100, state.hoistPMaxW) +
        slider('motorEffPct', 'η', 40, 100, 5, state.motorEffPct);
    }
    quickBar.innerHTML = html + `<div class="pl-quick-row"><button type="button" class="pl-quick-sheet-btn" data-qq-open-sheet="1">ปรับค่าทั้งหมด</button></div>`;

    quickBar.querySelector('[data-qq-open-sheet]')?.addEventListener('click', () => goldenUx.openBottomSheet());

    quickBar.querySelectorAll('input[data-qq-key]').forEach((inp) => {
      const k = inp.getAttribute('data-qq-key');
      inp.addEventListener('input', () => {
        state[k] = Number(inp.value);
        recordMissionAttempt();
        const vEl = document.getElementById(`qqv_${k}`);
        if (vEl) vEl.textContent = formatQuickVal(k, state[k]);
        syncControlsFromState();
        updateHudAndReadouts();
        drawCurrent();
      });
    });
    quickBar.querySelectorAll('[data-qq-coaster]').forEach((b) => b.addEventListener('click', () => {
      const p = COASTER_PRESETS[b.getAttribute('data-qq-coaster')];
      if (!p) return;
      state.coasterHRatio = p.hRatio;
      state.coasterMuK = p.muK;
      state.simTime3 = 0;
      recordMissionAttempt();
      syncControlsFromState(); renderQuickControls(); updateHudAndReadouts(); drawCurrent();
    }));
    syncRangeSliderFills(quickBar);
  }

  function updateHudAndReadouts() {
    const sum = computeDynamicMechanismSummary(state);
    const titleEl = document.getElementById('weMechTitle');
    const formulaEl = document.getElementById('weMechFormula');
    const bodyEl = document.getElementById('weMechBody');
    if (titleEl) titleEl.textContent = sum.titleTh;
    if (formulaEl) {
      const fTex = sum.formulaTex || '';
      if (fTex !== lastFormulaTex) {
        lastFormulaTex = fTex;
        if (fTex) { formulaEl.innerHTML = renderOfflineTexToHtml(fTex, false); formulaEl.hidden = false; }
        else { formulaEl.textContent = ''; formulaEl.hidden = true; }
      }
    }
    if (bodyEl) {
      const bKey = sum.bodyTex || sum.bodyTh || '';
      if (bKey !== lastBodyKey) {
        lastBodyKey = bKey;
        if (sum.bodyTex) bodyEl.innerHTML = renderOfflineMixedHtml(sum.bodyTex);
        else bodyEl.textContent = sum.bodyTh || '';
      }
    }
    syncMechToggleBtn();

    if (dockStatus) {
      const sv = getActiveParamSubview(state);
      let statusTex = '';
      if (sv === '1A') {
        const s = solveConstantWork(state);
        statusTex = s.isLifted ? 'ลอยตัว • $N = 0$ N' : `$N$ ${s.N.toFixed(1)} N • $f_k$ ${s.fk.toFixed(1)} N`;
      } else if (sv === '1B') {
        const ev = evaluateVariableTimeline(state.varX, state);
        statusTex = `$x$ ${ev.x.toFixed(1)} m • $W$ ${ev.workJ.toFixed(0)} J`;
      } else if (sv === '2A' || sv === '2B') {
        const s = solveSpringIncline({ massKg: state.massKg2, springK: state.springK, springX0: state.springX0, inclineDeg: state.inclineDeg, muK: state.muK2, g: state.g });
        statusTex = `$E_0$ ${s.e0.toFixed(0)} J • $h_{\\max}$ ${s.hMax.toFixed(2)} m`;
      } else if (sv === '3A' || sv === '3B') {
        const s = solveCoasterTrack({ radiusM: state.coasterR, hRatio: state.coasterHRatio, massKg: state.coasterMassKg, muK: state.coasterMuK, g: state.g });
        statusTex = s.detached ? `หลุดโค้ง ${s.detachInfo?.thetaDeg.toFixed(0)}°` : `$N_{\\mathrm{top}}$ ${s.nTop.toFixed(0)} N`;
      } else {
        const s = solvePowerHoist({ massKg: state.hoistMassKg, pMaxW: state.hoistPMaxW, motorEffPct: state.motorEffPct, angleDeg: state.hoistAngleDeg, muK: state.hoistMuK, g: state.g });
        statusTex = `$v_{\\max}$ ${s.vMax.toFixed(2)} m/s • $\\eta$ ${s.overallEffMaxPct.toFixed(0)}%`;
      }
      dockStatus.innerHTML = renderOfflineMixedHtml(statusTex);
    }

    const progressEl = document.getElementById('weMissionProgress');
    if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;

    if (activeMissionId) {
      const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
      const ev = evaluateMission(activeMissionId, state);
      if (m && ev) {
        if (ev.completed) {
          const assisted = isMissionAssisted(LAB_KEY, m.id);
          if (!assisted) {
            completedMissions.add(m.id);
            saveMissions();
          }
          recordMissionComplete(LAB_KEY, m.id, { solvedBySelf: !assisted });
          if (!missionSolvedExplain && m.solveExplanationTh) missionSolvedExplain = m.solveExplanationTh;
        }
        if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;
        document.getElementById('weMissionHudTitle').innerHTML = renderOfflineMixedHtml(m.titleTh);
        document.getElementById('weMissionHudGoal').innerHTML = renderOfflineMixedHtml(m.goalTh);
        document.getElementById('weMissionHudHint').innerHTML = renderOfflineMixedHtml(m.hintTh);
        const passCount = ev.checks.filter((c) => c.pass).length;
        document.getElementById('weMissionHudBadge').textContent = `ขั้นตอนย่อย ${passCount}/${ev.checks.length}`;
        const solveBtn = document.getElementById('weMissionSolveBtn');
        if (solveBtn) solveBtn.disabled = !(ev.completed || canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed }));
        const expEl = document.getElementById('weMissionHudExplain');
        if (expEl) {
          expEl.textContent = missionSolvedExplain;
          expEl.hidden = !missionSolvedExplain;
        }
        const ul = document.getElementById('weMissionHudChecks');
        ul.innerHTML = '';
        ev.checks.forEach((c) => {
          const li = document.createElement('li');
          li.className = c.pass ? 'is-pass' : '';
          li.innerHTML = renderOfflineMixedHtml(`${c.pass ? '[ผ่าน] ' : ''}${c.label}`);
          ul.appendChild(li);
        });
        renderMissionsList();
      }
    }
  }

  function renderMissionsList() {
    const host = document.getElementById('weMissionList');
    if (!host) return;
    host.innerHTML = '';
    LAB_MISSIONS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-mission-btn${completedMissions.has(m.id) ? ' is-done' : ''}`;
      const strong = document.createElement('strong');
      strong.innerHTML = renderOfflineMixedHtml(m.titleTh);
      const small = document.createElement('small');
      small.innerHTML = completedMissions.has(m.id) ? 'สำเร็จแล้ว • แตะเพื่อทบทวน' : renderOfflineMixedHtml(m.goalTh);
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        activeMissionId = m.id;
        missionAttempts = 0;
        missionHintViewed = false;
        missionSolvedExplain = '';
        if (missionHud) missionHud.hidden = false;
        setMechBarVisible(false);
        document.getElementById('weMissionHudHint').hidden = true;
        const expEl = document.getElementById('weMissionHudExplain');
        if (expEl) { expEl.textContent = ''; expEl.hidden = true; }
        if (m.startPatch && !completedMissions.has(m.id)) {
          clearMissionAssisted(LAB_KEY, m.id);
          Object.assign(state, m.startPatch);
          syncControlsFromState();
        }
        expandTouchedAdvanced(m.startPatch || {});
        if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
        updateHudAndReadouts();
      });
      host.appendChild(btn);
    });
  }

  function renderScenariosList() {
    const host = document.getElementById('weScenarioList');
    if (!host) return;
    host.innerHTML = '';
    QUICK_SCENARIOS.forEach((sc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pl-preset-btn';
      const strong = document.createElement('strong');
      strong.innerHTML = renderOfflineMixedHtml(sc.titleTh);
      const small = document.createElement('small');
      small.innerHTML = renderOfflineMixedHtml(sc.descTh);
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        Object.assign(state, sc.patch);
        if (sc.patch.muK !== undefined && sc.patch.activeMode === 'mode2') state.muK2 = sc.patch.muK;
        expandTouchedAdvanced(sc.patch);
        if (sc.patch.activeMode) switchMode(sc.patch.activeMode, false);
        syncControlsFromState();
        syncSidebarParamGroups();
        renderSubViewBar();
        renderQuickControls();
        updateHudAndReadouts();
        drawCurrent();
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
      });
      host.appendChild(btn);
    });
  }

  function switchMode(mode, keepMission = false) {
    goldenUx.closePopover();
    state.activeMode = mode;
    if (!keepMission && mode === 'charts' && state.splitActive) setSplitMode(false);
    document.querySelectorAll('[role="tab"][data-mode]').forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.getAttribute('data-mode') === mode));
    });
    if (panelStage) panelStage.hidden = mode === 'charts';
    if (panelCharts) panelCharts.hidden = mode !== 'charts' && !state.splitActive;

    syncSidebarParamGroups();
    renderSubViewBar();
    renderQuickControls();
    syncMiniChartUi();
    updateHudAndReadouts();
    invalidateMetrics();
    drawCurrent();
  }

  function setSplitMode(active) {
    if (active && window.innerWidth < 1100) {
      switchMode('charts');
      return;
    }
    const next = Boolean(active) && window.innerWidth >= 1100;
    state.splitActive = next;
    document.body.classList.toggle('pl-split-active', next);
    splitBtn?.setAttribute('aria-pressed', String(next));
    splitBtn?.classList.toggle('is-active', next);
    if (next) {
      if (state.activeMode === 'charts') state.activeMode = 'mode1';
      if (panelStage) panelStage.hidden = false;
      if (panelCharts) panelCharts.hidden = false;
      setMechBarVisible(false);
      document.getElementById('ggSidebarCloseBtn')?.click();
    } else if (panelCharts && state.activeMode !== 'charts') {
      panelCharts.hidden = true;
    }
    syncMiniChartUi();
    invalidateMetrics();
    drawCurrent();
  }

  window.matchMedia('(max-width: 1099px)').addEventListener?.('change', (e) => {
    if (e.matches && state.splitActive) setSplitMode(false);
  });

  // Strict On-Demand rAF Loop (Zero-Idle-GPU)
  let rafId = 0;
  let lastTs = 0;

  function stepAnimation(ts) {
    if (!state.playing) { rafId = 0; lastTs = 0; return; }
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const dt = rawDt * SPEEDS[state.speedIdx];

    const stepMode = state.activeMode === 'charts'
      ? ((chartsParamGroup === '1A' || chartsParamGroup === '1B') ? 'mode1'
        : (chartsParamGroup === '2A' || chartsParamGroup === '2B' || chartsParamGroup === '2') ? 'mode2'
          : (chartsParamGroup === '3A' || chartsParamGroup === '3B' || chartsParamGroup === '3') ? 'mode3' : 'mode4')
      : state.activeMode;

    if (stepMode === 'mode1') {
      if (state.mode1SubView === '1B' || chartsParamGroup === '1B') {
        state.varX += dt * 2.2;
        if (state.varX > (state.distanceM || 8)) state.varX = 0;
      } else {
        state.workProgress = (state.workProgress + dt * 0.30) % 1.0;
      }
    } else if (stepMode === 'mode2') {
      const s = solveSpringIncline({ massKg: state.massKg2, springK: state.springK, springX0: state.springX0, inclineDeg: state.inclineDeg, muK: state.muK2, g: state.g });
      state.simTime2 = (state.simTime2 + dt * 0.9) % Math.max(1.2, s.tEndCycle);
    } else if (stepMode === 'mode3') {
      const s = solveCoasterTrack({ radiusM: state.coasterR, hRatio: state.coasterHRatio, massKg: state.coasterMassKg, muK: state.coasterMuK, g: state.g });
      state.simTime3 = (state.simTime3 + dt * 0.85) % s.loopPeriodSec;
    } else if (stepMode === 'mode4') {
      const s = solvePowerHoist({ massKg: state.hoistMassKg, pMaxW: state.hoistPMaxW, motorEffPct: state.motorEffPct, angleDeg: state.hoistAngleDeg, muK: state.hoistMuK, g: state.g });
      state.simTime4 = (state.simTime4 + dt * 0.95) % Math.max(1.5, s.tTotal);
    }

    drawCurrent();
    if (!lastHudSyncTs || ts - lastHudSyncTs >= 80) {
      lastHudSyncTs = ts;
      syncControlsFromState();
      updateHudAndReadouts();
    }
    rafId = requestAnimationFrame(stepAnimation);
  }

  function setPlaying(play) {
    state.playing = Boolean(play);
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    playBtn?.setAttribute('aria-label', state.playing ? 'หยุดชั่วคราว' : 'เล่นการจำลอง');
    if (state.playing && !rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(stepAnimation);
    } else if (!state.playing && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    }
  }

  // Bind UI
  document.querySelectorAll('[role="tab"][data-mode]').forEach((tab) => {
    tab.addEventListener('click', () => switchMode(tab.getAttribute('data-mode')));
  });
  document.querySelectorAll('.pl-sb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      goldenUx.closePopover();
      const target = btn.getAttribute('data-sb-tab');
      document.querySelectorAll('.pl-sb-tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.pl-sb-pane').forEach((p) => {
        p.hidden = p.getAttribute('data-sb-pane') !== target;
      });
    });
  });

  const bindRange = (id, key) => {
    const el = document.getElementById(id);
    el?.addEventListener('input', () => {
      state[key] = Number(el.value);
      recordMissionAttempt();
      syncControlsFromState();
      updateHudAndReadouts();
      drawCurrent();
    });
  };
  bindRange('slMassKg', 'massKg');
  bindRange('slPullForce', 'pullForceN');
  bindRange('slPullAngle', 'pullAngleDeg');
  bindRange('slMuK', 'muK');
  bindRange('slVarPeak', 'varPeakForceN');
  bindRange('slVarX', 'varX');
  bindRange('slSpringK', 'springK');
  bindRange('slSpringX0', 'springX0');
  bindRange('slInclineDeg', 'inclineDeg');
  bindRange('slMuK2', 'muK2');
  bindRange('slCoasterH', 'coasterHRatio');
  bindRange('slCoasterMu', 'coasterMuK');
  bindRange('slHoistPMax', 'hoistPMaxW');
  bindRange('slHoistMass', 'hoistMassKg');
  bindRange('slMotorEff', 'motorEffPct');

  document.querySelectorAll('[data-var-profile]').forEach((b) => b.addEventListener('click', () => {
    state.varProfile = b.getAttribute('data-var-profile');
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  }));
  document.querySelectorAll('[data-coaster-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = COASTER_PRESETS[b.getAttribute('data-coaster-preset')];
    if (!p) return;
    state.coasterHRatio = p.hRatio;
    state.coasterMuK = p.muK;
    state.simTime3 = 0;
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  }));
  document.getElementById('btnJumpLoopTop')?.addEventListener('click', () => {
    setPlaying(false);
    const sol = solveCoasterTrack({ radiusM: state.coasterR, hRatio: state.coasterHRatio, massKg: state.coasterMassKg, muK: state.coasterMuK, g: state.g });
    state.simTime3 = sol.tAtLoopTop;
    updateHudAndReadouts(); drawCurrent();
  });
  document.querySelectorAll('[data-hoist-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = HOIST_PRESETS[b.getAttribute('data-hoist-preset')];
    if (!p) return;
    state.hoistAngleDeg = p.angleDeg;
    state.hoistMuK = p.muK;
    state.simTime4 = 1.2;
    recordMissionAttempt();
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  }));

  document.getElementById('btnResetCam')?.addEventListener('click', () => { const d = defaultCams(); if (d[state.activeMode]) cams[state.activeMode] = d[state.activeMode]; drawCurrent(); });
  document.getElementById('btnResetCam1')?.addEventListener('click', () => { cams.mode1 = defaultCams().mode1; drawCurrent(); });
  document.getElementById('btnResetCam2')?.addEventListener('click', () => { cams.mode2 = defaultCams().mode2; drawCurrent(); });
  document.getElementById('btnResetCam3')?.addEventListener('click', () => { cams.mode3 = defaultCams().mode3; drawCurrent(); });
  document.getElementById('btnResetCam4')?.addEventListener('click', () => { cams.mode4 = defaultCams().mode4; drawCurrent(); });

  const bindLayer = (idA, idB, key) => {
    const h = (val) => {
      state.layers[key] = val;
      if (key === 'showMechBar') setMechBarVisible(val);
      else syncControlsFromState();
      drawCurrent();
    };
    document.getElementById(idA)?.addEventListener('change', (e) => h(e.target.checked));
    document.getElementById(idB)?.addEventListener('change', (e) => h(e.target.checked));
  };
  bindLayer('chkShowVel', 'popShowVel', 'showVelocityVec');
  bindLayer('chkShowForce', 'popShowForce', 'showForceVec');
  bindLayer('chkShowSecondary', 'popShowSecondary', 'showSecondaryLabels');
  bindLayer('chkShowMechBar', 'popShowMechBar', 'showMechBar');

  playBtn?.addEventListener('click', () => {
    if (!state.playing) recordSimInteract(LAB_KEY, 'run');
    setPlaying(!state.playing);
  });
  speedBtn?.addEventListener('click', () => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    speedBtn.textContent = `${SPEEDS[state.speedIdx]}×`;
  });
  document.getElementById('weResetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    state.workProgress = 0; state.varX = 0;
    state.simTime2 = 0; state.simTime3 = 0; state.simTime4 = 0;
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  });
  quickToggleBtn?.addEventListener('click', () => {
    quickBarOpen = !quickBarOpen;
    if (quickBarOpen && window.innerWidth < 1100) {
      if (state.layers.showMechBar) setMechBarVisible(false);
      if (!miniCollapsed) { miniCollapsed = true; syncMiniChartUi(); }
    }
    renderQuickControls(); invalidateMetrics(); drawCurrent();
  });

  document.querySelectorAll('.pl-mini-tab').forEach((tab) => {
    tab.addEventListener('click', () => { miniView = tab.getAttribute('data-mini-view') || 'bars'; syncMiniChartUi(); drawCurrent(); });
  });
  document.querySelectorAll('[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      const next = btn.getAttribute('data-view-mode') || '3d';
      state.viewMode = next;
      if (next === 'compare') {
        miniCollapsed = true;
        if (tipEl) tipEl.hidden = true;
        if (state.layers.showMechBar) setMechBarVisible(false);
      }
      syncViewModeUi(); syncMiniChartUi(); invalidateMetrics(); drawCurrent();
      if (isEmbed) sharedShell?.notifyResize?.(next === 'compare' && window.innerWidth < 768 ? 500 : (window.innerWidth <= 480 ? 360 : 440));
    });
  });
  const setFbd = (val) => { state.showFBD = Boolean(val); syncViewModeUi(); drawCurrent(); };
  fbdBtn?.addEventListener('click', () => setFbd(!state.showFBD));
  document.getElementById('chkShowFbd')?.addEventListener('change', (e) => setFbd(e.target.checked));
  document.getElementById('popShowFbd')?.addEventListener('change', (e) => setFbd(e.target.checked));

  sharedShell = attachSharedLabControls({
    labSlug: 'work-and-energy',
    standaloneUrl: 'https://golftaweerak.github.io/work-and-energy/',
    state,
    bridgeSchema: WE_BRIDGE_SCHEMA,
    isEmbed,
    ids: {
      exportPngBtn: 'btnExportDiagramPng',
      copyQuizBtn: 'btnCopyQuizLink',
      embedOpenBtn: 'weEmbedOpenBtn',
      touchOrbitBtn: 'weTouchOrbitBtn'
    },
    getActiveSubView: getActiveParamSubview,
    renderDiagram2D: renderModeDiagram2D,
    setPlaying,
    syncViewModeUi,
    syncGravityUi,
    syncTouchPolicy,
    updateHud: updateHudAndReadouts,
    drawCurrent,
    invalidateMetrics,
    onResize: () => { renderQuickControls(); syncMechToggleBtn(); },
    syncThemeMetaFn: syncThemeMeta,
    dispose3D: disposeWorkEnergyLab3D
  });

  miniCollapseBtn?.addEventListener('click', () => {
    miniCollapsed = !miniCollapsed;
    syncMiniChartUi(); drawCurrent();
  });
  document.querySelectorAll('[data-chart-param]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chartsParamGroup = btn.getAttribute('data-chart-param') || '1A';
      syncSidebarParamGroups();
      if (state.activeMode === 'charts') renderLiveCharts({ ...state, chartsParamGroup }, isDarkMode());
    });
  });
  mechToggleBtn?.addEventListener('click', () => {
    const shown = Boolean(mechBar && !mechBar.hidden && (window.innerWidth >= 1100 || mechBar.classList.contains('is-user-shown')));
    setMechBarVisible(!shown); drawCurrent();
  });
  document.getElementById('weMechCloseBtn')?.addEventListener('click', () => setMechBarVisible(false));
  splitBtn?.addEventListener('click', () => setSplitMode(!state.splitActive));

  const setPopOpen = (open) => {
    if (!displayPop) return;
    displayPop.hidden = !open;
    displayBtn?.setAttribute('aria-expanded', String(open));
  };
  displayBtn?.addEventListener('click', () => setPopOpen(Boolean(displayPop?.hidden)));
  document.getElementById('weDisplayCloseBtn')?.addEventListener('click', () => setPopOpen(false));
  document.addEventListener('pointerdown', (e) => {
    if (displayPop && !displayPop.hidden && !displayPop.contains(e.target) && !displayBtn?.contains(e.target)) setPopOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (displayPop && !displayPop.hidden) setPopOpen(false);
      else if (state.splitActive) setSplitMode(false);
    }
  });

  document.getElementById('ggColorModeBtn')?.addEventListener('click', () => { toggleColorMode?.(); syncThemeMeta(); drawCurrent(); });
  const guideDialog = document.getElementById('guideDialog');
  document.getElementById('openGuideBtn')?.addEventListener('click', () => guideDialog?.showModal?.());
  document.getElementById('closeGuideBtn')?.addEventListener('click', () => guideDialog?.close?.());

  document.getElementById('weMissionHudCloseBtn')?.addEventListener('click', () => { activeMissionId = null; if (missionHud) missionHud.hidden = true; });
  document.getElementById('weMissionHintBtn')?.addEventListener('click', () => {
    const h = document.getElementById('weMissionHudHint');
    if (h) h.hidden = !h.hidden;
    missionHintViewed = true;
    const solveBtn = document.getElementById('weMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  });
  document.getElementById('weMissionSolveBtn')?.addEventListener('click', () => {
    const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
    if (!m || !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed })) return;
    markMissionAssisted(LAB_KEY, m.id);
    Object.assign(state, m.solvePatch);
    expandTouchedAdvanced(m.solvePatch);
    missionSolvedExplain = m.solveExplanationTh || '';
    if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  });

  try { if (!isEmbed && state.viewMode !== 'compare' && tipEl && localStorage.getItem(TIP_KEY) !== '1' && window.innerWidth >= 1100) tipEl.hidden = false; } catch { /* ignore */ }
  document.getElementById('weTipCloseBtn')?.addEventListener('click', () => { if (tipEl) tipEl.hidden = true; try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ } });

  // Pane-scoped 1:1 turntable orbit + 1B F(x) scrubber drag
  const inRect = (px, py, r) => Boolean(r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  let lastX = 0; let lastY = 0;
  const applyScrub = (px, sr) => {
    const frac = Math.max(0, Math.min(1, (px - sr.x) / Math.max(1, sr.w)));
    state.varX = Math.round(frac * (sr.L || 8) * 10) / 10;
    syncControlsFromState(); updateHudAndReadouts(); drawCurrent();
  };

  canvas?.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const sr = state.activeMode === 'mode1' && state.mode1SubView === '1B'
      ? ((state.viewMode === '3d' && !fellBackToDiagram) ? getLastWorkScrubberRect() : diagramScrubberRect)
      : null;
    if (inRect(px, py, sr)) {
      dragMode = 'scrub'; syncTouchPolicy(); setPlaying(false); applyScrub(px, sr);
    } else if (sharedShell.isTouchOrbitAllowed() && inRect(px, py, last3dPaneRect)) {
      dragMode = 'orbit';
    } else {
      dragMode = null;
    }
    lastX = e.clientX; lastY = e.clientY;
    if (dragMode) canvas.setPointerCapture?.(e.pointerId);
  });
  canvas?.addEventListener('pointermove', (e) => {
    if (!dragMode) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (dragMode === 'scrub') {
      const r = canvas.getBoundingClientRect();
      const sr = (state.viewMode === '3d' && !fellBackToDiagram) ? getLastWorkScrubberRect() : diagramScrubberRect;
      if (sr) applyScrub(e.clientX - r.left, sr);
    } else {
      const cam = currentCam();
      cam.yawDeg = ((cam.yawDeg - dx * 0.42 + 180) % 360) - 180;
      cam.pitchDeg = Math.max(6, Math.min(78, cam.pitchDeg + dy * 0.34));
      drawCurrent();
    }
  });
  const endDrag = () => { dragMode = null; syncTouchPolicy(); };
  canvas?.addEventListener('pointerup', endDrag);
  canvas?.addEventListener('pointercancel', endDrag);
  canvas?.addEventListener('wheel', (e) => {
    if (!canvas || !last3dPaneRect || !sharedShell.isTouchOrbitAllowed()) return;
    const r = canvas.getBoundingClientRect();
    if (!inRect(e.clientX - r.left, e.clientY - r.top, last3dPaneRect)) return;
    e.preventDefault();
    const cam = currentCam();
    cam.zoom = Math.max(0.6, Math.min(2.0, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    drawCurrent();
  }, { passive: false });

  renderOfflineStaticMath(document);
  setMechBarVisible(state.layers.showMechBar);
  renderMissionsList();
  renderScenariosList();
  syncControlsFromState();
  syncSidebarParamGroups();
  renderSubViewBar();
  renderQuickControls();
  syncGravityUi();
  syncViewModeUi();
  syncMiniChartUi();
  updateHudAndReadouts();
  drawCurrent();
  sharedShell.notifyReady(getActiveParamSubview(state));
  document.fonts?.ready?.then(() => drawCurrent()).catch(() => {});
  window.addEventListener('gg-fonts-ready', () => drawCurrent(), { once: true });
}
