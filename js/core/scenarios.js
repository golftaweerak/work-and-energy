/**
 * Quick Scenarios (10) & Dynamic Mechanism Summaries for Work & Energy 3D Lab
 * Pure JS — Zero DOM imports, zero institutional abbreviations.
 */

import { solveConstantWork, evaluateVariableTimeline } from './physics-work.js?v=3';
import { solveSpringIncline } from './physics-spring-incline.js?v=3';
import { solveCoasterTrack } from './physics-coaster.js?v=3';
import { solvePowerHoist } from './physics-power.js?v=3';

export function getActiveParamSubview(state = {}) {
  if (state.activeMode === 'mode1') return state.mode1SubView || '1A';
  if (state.activeMode === 'mode2') return state.mode2SubView || '2A';
  if (state.activeMode === 'mode3') return state.mode3SubView || '3A';
  if (state.activeMode === 'mode4') return state.mode4SubView || '4A';
  return '1A';
}

export const QUICK_SCENARIOS = [
  {
    id: 'optimal-pull',
    titleTh: '1. มุมดึงที่คุ้มแรงที่สุด',
    descTh: 'ดึงกล่อง $\\mu_k = 0.50$ ที่มุม $\\theta = 26.6^\\circ$ ลดแรงเสียดทาน',
    patch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 32, pullAngleDeg: 27, muK: 0.50, initialSpeedMs: 0, workProgress: 0.55 }
  },
  {
    id: 'liftoff',
    titleTh: '2. ดึงแรงจนกล่องลอยจากพื้น ($N = 0$)',
    descTh: 'เพิ่มมุม $\\theta = 65^\\circ$ และแรง $F = 65\\,\\text{N}$ จน $F\\sin\\theta > mg$',
    patch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 65, pullAngleDeg: 65, muK: 0.30, initialSpeedMs: 0, workProgress: 0.48 }
  },
  {
    id: 'var-sign-change',
    titleTh: '3. แรงเปลี่ยนทิศ (งานบวก → งานลบ)',
    descTh: 'พื้นที่ใต้กราฟช่วงท้ายติดลบทำให้พลังงานจลน์ $E_k$ ลดลง',
    patch: { activeMode: 'mode1', mode1SubView: '1B', varProfile: 'sign-change', varPeakForceN: 80, varX: 7.5, massKg: 5, initialSpeedMs: 0 }
  },
  {
    id: 'spring-smooth',
    titleTh: '4. ปืนสปริงพื้นเอียงลื่น ($\\mu_k = 0$)',
    descTh: 'พลังงานสปริง $E_s$ เปลี่ยนเป็น $E_p$ ได้ครบ 100%',
    patch: { activeMode: 'mode2', mode2SubView: '2A', springK: 360, springX0: 0.70, inclineDeg: 30, muK: 0, massKg2: 2.0, simTime2: 0.65 }
  },
  {
    id: 'spring-stuck',
    titleTh: '5. มวลติดค้างบนพื้นเอียงฝืด',
    descTh: 'เมื่อ $\\tan\\alpha \\le \\mu_k$ มวลหยุดค้างที่จุดสูงสุดไม่ไถลกลับ',
    patch: { activeMode: 'mode2', mode2SubView: '2A', springK: 380, springX0: 0.75, inclineDeg: 22, muK: 0.50, massKg2: 2.0, simTime2: 0.90 }
  },
  {
    id: 'coaster-detach',
    titleTh: '6. ห่วงตีลังกาต่ำกว่าวิกฤต ($2.0R$)',
    descTh: '$N = 0$ ก่อนถึงยอดห่วง รถหลุดโค้งเป็นวิถีโปรเจกไทล์',
    patch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.0, coasterMuK: 0, coasterR: 2.0, simTime3: 1.55 }
  },
  {
    id: 'coaster-critical',
    titleTh: '7. ห่วงตีลังกาค่าวิกฤตพอดี ($2.5R$)',
    descTh: 'ที่ยอดห่วง $N = 0$ พอดี และ $v_{\\mathrm{top}} = \\sqrt{gR}$',
    patch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.5, coasterMuK: 0, coasterR: 2.0, simTime3: 1.65 }
  },
  {
    id: 'coaster-safe',
    titleTh: '8. ห่วงตีลังกาปลอดภัย ($3.2R$)',
    descTh: 'แรงแนวฉาก $N$ ช่วยกดรถให้ผ่านยอดห่วงได้อย่างมั่นคง',
    patch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 3.2, coasterMuK: 0, coasterR: 2.0, simTime3: 1.55 }
  },
  {
    id: 'winch-vertical',
    titleTh: '9. มอเตอร์กว้านแนวดิ่ง $90^\\circ$',
    descTh: 'ดูความเร็วปลาย $v_{\\max} = P_{\\max}/mg$ เมื่อกำลังเต็มพิกัด',
    patch: { activeMode: 'mode4', mode4SubView: '4A', hoistAngleDeg: 90, hoistMuK: 0, hoistMassKg: 50, hoistPMaxW: 1500, motorEffPct: 80, simTime4: 2.4 }
  },
  {
    id: 'winch-incline',
    titleTh: '10. กว้านลากมวลขึ้นพื้นเอียง $30^\\circ$',
    descTh: 'เทียบความร้อนสูญเสีย $E_{\\mathrm{th}}$ จากมอเตอร์และรางเอียง',
    patch: { activeMode: 'mode4', mode4SubView: '4A', hoistAngleDeg: 30, hoistMuK: 0.25, hoistMassKg: 60, hoistPMaxW: 1800, motorEffPct: 75, simTime4: 2.5 }
  }
];

export function computeDynamicMechanismSummary(state = {}) {
  const sv = getActiveParamSubview(state);

  if (sv === '1A') {
    const sol = solveConstantWork({
      massKg: state.massKg ?? 5,
      pullForceN: state.pullForceN ?? 40,
      pullAngleDeg: state.pullAngleDeg ?? 30,
      muK: state.muK ?? 0.30,
      initialSpeedMs: state.initialSpeedMs ?? 0,
      distanceM: state.distanceM ?? 8
    });
    if (sol.isLifted) {
      return {
        titleTh: 'กล่องลอยตัวจากพื้น (N = 0)',
        formulaTex: 'F\\sin\\theta \\ge mg \\implies N = 0,\\; f_k = 0',
        bodyTex: `แรงดึงแนวดิ่ง $F_y = ${sol.Fy.toFixed(1)}\\,\\text{N}$ มากกว่าน้ำหนัก $mg = ${sol.mg.toFixed(1)}\\,\\text{N}$ ทำให้กล่องลอยขึ้นและไร้แรงเสียดทาน`,
        bodyTh: `แรงดึงแนวดิ่ง ${sol.Fy.toFixed(1)} N มากกว่าน้ำหนัก ${sol.mg.toFixed(1)} N กล่องจึงลอยขึ้นจากพื้น`
      };
    }
    return {
      titleTh: sol.isStuck ? 'กล่องหยุดนิ่ง (แรงไม่พอ)' : 'งานจากแรงดึงทำมุม θ',
      formulaTex: 'W_{\\mathrm{net}} = (F\\cos\\theta - \\mu_k N)s = \\Delta E_k',
      bodyTex: `เมื่อ $N = ${sol.N.toFixed(1)}\\,\\text{N}$ จะได้ $f_k = ${sol.fk.toFixed(1)}\\,\\text{N}$ • มุมประหยัดแรงที่สุด $\\theta_{\\mathrm{opt}} = ${sol.optimalAngleDeg.toFixed(1)}^\\circ$`,
      bodyTh: `N = ${sol.N.toFixed(1)} N, fk = ${sol.fk.toFixed(1)} N • มุมคุ้มแรงที่สุด ${sol.optimalAngleDeg.toFixed(1)}°`
    };
  }

  if (sv === '1B') {
    const ev = evaluateVariableTimeline(state.varX ?? 4.0, {
      varProfile: state.varProfile || 'spring',
      distanceM: state.distanceM ?? 8,
      varPeakForceN: state.varPeakForceN ?? 80,
      massKg: state.massKg ?? 5,
      initialSpeedMs: state.initialSpeedMs ?? 0
    });
    return {
      titleTh: 'งานของแรงแปรผัน F(x)',
      formulaTex: 'W = \\int_{x_1}^{x_2} F(x)\\,dx = \\Delta E_k',
      bodyTex: `พื้นที่ใต้กราฟช่วง $0 \\to ${ev.x.toFixed(1)}\\,\\text{m}$ ได้งาน $W = ${ev.workJ.toFixed(1)}\\,\\text{J}$ เท่ากับ $\\Delta E_k = ${ev.deltaEk.toFixed(1)}\\,\\text{J}$`,
      bodyTh: `พื้นที่ใต้กราฟถึง x = ${ev.x.toFixed(1)} m เท่ากับ W = ${ev.workJ.toFixed(1)} J = ΔEk`
    };
  }

  if (sv === '2A' || sv === '2B') {
    const sol = solveSpringIncline({
      massKg: state.massKg2 ?? 2,
      springK: state.springK ?? 300,
      springX0: state.springX0 ?? 0.65,
      inclineDeg: state.inclineDeg ?? 30,
      muK: state.muK2 ?? state.muK ?? 0.20
    });
    const outcomeTh = sol.outcome === 'stuck-at-launch'
      ? 'แรงสปริงไม่พอปล่อยมวล'
      : (sol.outcome === 'stuck-on-incline' ? 'หยุดค้างบนพื้นเอียง' : (sol.outcome === 'stops-on-spring' ? 'หยุดก่อนพ้นสปริง' : 'ไถลกลับลงมาอัดสปริง'));
    return {
      titleTh: `สปริง & พื้นเอียง: ${outcomeTh}`,
      formulaTex: '\\frac{1}{2}kx_0^2 = mgh + \\mu_k mg\\cos\\alpha\\cdot s + \\frac{1}{2}mv^2',
      bodyTex: `พลังงานตั้งต้น $E_0 = ${sol.e0.toFixed(1)}\\,\\text{J}$ • ระยะสูงสุด $s_{\\max} = ${sol.sMax.toFixed(2)}\\,\\text{m}$ ($h = ${sol.hMax.toFixed(2)}\\,\\text{m}$)`,
      bodyTh: `E0 = ${sol.e0.toFixed(1)} J • s_max = ${sol.sMax.toFixed(2)} m • h_max = ${sol.hMax.toFixed(2)} m`
    };
  }

  if (sv === '3A' || sv === '3B') {
    const sol = solveCoasterTrack({
      radiusM: state.coasterR ?? 2.0,
      hRatio: state.coasterHRatio ?? 2.5,
      massKg: state.coasterMassKg ?? 2.0,
      muK: state.coasterMuK ?? 0
    });
    return {
      titleTh: sol.detached ? 'รถหลุดโค้งก่อนถึงยอดห่วง!' : (sol.turnedBack ? 'ความสูงไม่พอขึ้นยอดห่วง' : 'ผ่านห่วงตีลังกาได้สมบูรณ์'),
      formulaTex: 'N = mg\\cos\\phi + \\frac{mv^2}{R},\\quad h_{\\min} = 2.5R',
      bodyTex: sol.detached
        ? `แรงแนวฉาก $N = 0$ ที่มุม $${sol.detachInfo?.thetaDeg.toFixed(1)}^\\circ$ จากนั้นเคลื่อนที่แบบโปรเจกไทล์`
        : `ที่ยอดห่วง $N_{\\mathrm{top}} = ${sol.nTop.toFixed(1)}\\,\\text{N}$ และ $v_{\\mathrm{top}} = ${sol.vTop.toFixed(2)}\\,\\text{m/s}$`,
      bodyTh: sol.detached
        ? `หลุดโค้งที่มุม ${sol.detachInfo?.thetaDeg.toFixed(1)}° เข้าสู่วิถีโปรเจกไทล์`
        : `ผ่านยอดห่วง: N_top = ${sol.nTop.toFixed(1)} N, v_top = ${sol.vTop.toFixed(2)} m/s`
    };
  }

  const sol = solvePowerHoist({
    massKg: state.hoistMassKg ?? 50,
    pMaxW: state.hoistPMaxW ?? 1500,
    motorEffPct: state.motorEffPct ?? 80,
    angleDeg: state.hoistAngleDeg ?? 90,
    muK: state.hoistMuK ?? 0
  });
  return {
    titleTh: `มอเตอร์กว้าน (${sol.angleDeg.toFixed(0)}°)`,
    formulaTex: 'P = Fv,\\quad v_{\\max} = \\frac{P_{\\max}}{mg\\sin\\alpha + f_k}',
    bodyTex: `ความเร็วปลายคงที่ $v_{\\max} = ${sol.vMax.toFixed(2)}\\,\\text{m/s}$ • ประสิทธิภาพรวม $\\eta = ${sol.overallEffMaxPct.toFixed(1)}\\%$`,
    bodyTh: `v_max = ${sol.vMax.toFixed(2)} m/s • Pmax = ${(sol.pMaxW / 1000).toFixed(2)} kW • η = ${sol.overallEffMaxPct.toFixed(1)}%`
  };
}
