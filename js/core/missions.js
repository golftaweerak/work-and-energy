/**
 * 8 Auto-Checked Interactive Missions for Work & Energy 3D Lab
 * Zero institutional abbreviations, zero emojis.
 */

import { solveConstantWork, evaluateVariableTimeline } from './physics-work.js?v=39';
import { solveSpringIncline } from './physics-spring-incline.js?v=39';
import { solveCoasterTrack } from './physics-coaster.js?v=39';
import { solvePowerHoist } from './physics-power.js?v=39';

export const GLOSSARY_TERMS = {
  Work: {
    title: 'งาน (Work)',
    formulaLatex: 'W = Fs\\cos\\theta',
    body: 'งานของแรงคงตัวคือผลคูณขององค์ประกอบแรงในแนวการกระจัดกับระยะทาง มีหน่วยจูล (J) โดยหาก θ < 90° งานเป็นบวก, θ = 90° งานเป็นศูนย์ และ θ > 90° งานเป็นลบ'
  },
  KineticEnergy: {
    title: 'พลังงานจลน์ (Kinetic Energy)',
    formulaLatex: 'E_k = \\frac{1}{2}mv^2,\\; W_{\\mathrm{net}} = \\Delta E_k',
    body: 'พลังงานจากการเคลื่อนที่ของวัตถุ เพิ่มขึ้นเป็นกำลังสองของอัตราเร็ว และเชื่อมโยงกับงานสุทธิตามทฤษฎีบทงาน–พลังงาน'
  },
  PotentialEnergy: {
    title: 'พลังงานศักย์ (Potential Energy)',
    formulaLatex: 'E_p = mgh,\\; E_s = \\frac{1}{2}kx^2',
    body: 'พลังงานสะสมตามตำแหน่งหรือการเปลี่ยนรูป ได้แก่ พลังงานศักย์โน้มถ่วงและพลังงานศักย์ยืดหยุ่นของสปริง ซึ่งเป็นแรงอนุรักษ์'
  },
  MechanicalEnergy: {
    title: 'พลังงานกลรวม (Mechanical Energy)',
    formulaLatex: 'E = E_k + E_p + E_s,\\; E_{\\mathrm{th}} = f_k s',
    body: 'เมื่อไม่มีแรงไม่อนุรักษ์ (เช่น แรงเสียดทาน) มากระทำ พลังงานกลรวมจะคงที่ตลอดการเคลื่อนที่ แต่ถ้ามีแรงเสียดทาน พลังงานบางส่วนจะเปลี่ยนเป็นความร้อน'
  },
  LoopTheLoop: {
    title: 'ห่วงตีลังกาวิกฤต',
    formulaLatex: 'h_{\\min} = 2.5R,\\; v_{\\mathrm{top}} = \\sqrt{gR}',
    body: 'เงื่อนไขที่รถผ่านยอดห่วงตีลังการัศมี R ได้โดยไม่หลุดโค้งคือ N ≥ 0 ที่จุดสูงสุด เมื่ออนุรักษ์พลังงานจากจุดปล่อยจะได้ความสูงต่ำสุด 2.5R'
  },
  Power: {
    title: 'กำลังเครื่องกล (Mechanical Power)',
    formulaLatex: 'P_{\\mathrm{out}} = \\eta P_{\\mathrm{in}} = Fv,\\; v_{\\max} = \\frac{\\eta P_{\\mathrm{in}}}{F_{\\text{ต้าน}}}',
    body: 'อัตราการทำงานหรือการถ่ายโอนพลังงาน มีหน่วยวัตต์ (W = J/s) เมื่อสไลเดอร์กำหนดกำลังไฟฟ้าขาเข้าและประสิทธิภาพมอเตอร์ η จะได้ความเร็วปลายตามแรงต้านรวม'
  }
};

export function canUnlockMissionSolve({ attempts = 0, hintViewed = false } = {}) {
  return Number(attempts) >= 1 || Boolean(hintViewed);
}

export const LAB_MISSIONS = [
  {
    id: 'm1-angle-reduce-fk',
    titleTh: '1. เพิ่มมุม $\\theta$ เพื่อลดแรงเสียดทาน',
    goalTh: 'ตั้งมุมดึง $\\theta$ ช่วง 20°–35° เพื่อลด $N$ และ $f_k$ บนพื้น $\\mu_k = 0.50$',
    hintTh: 'เมื่อ $F\\sin\\theta$ เพิ่มขึ้น แรงแนวฉาก $N = mg - F\\sin\\theta$ จะลดลง ทำให้ $f_k$ ลดลงตาม',
    solveExplanationTh: 'การดึงทำมุม θ = 27° ช่วยยกกล่องบางส่วน ทำให้แรงแนวฉาก N = mg − F sinθ ลดลง แรงเสียดทาน fk = μkN จึงลดลงตามมุมคุ้มแรงใกล้ tanθ = μk',
    startPatch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 32, pullAngleDeg: 5, muK: 0.50 },
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 32, pullAngleDeg: 27, muK: 0.50 },
    checks: [
      { label: 'อยู่ในโหมด 1A (งานแรงคงตัว)', test: (s) => s.activeMode === 'mode1' && (s.mode1SubView || '1A') === '1A' },
      { label: 'พื้นฝืด $\\mu_k \\ge 0.48$ และมุมดึง $\\theta$ ช่วง 20°–35°', test: (s) => (s.muK ?? 0) >= 0.48 && (s.pullAngleDeg ?? 0) >= 20 && (s.pullAngleDeg ?? 0) <= 35 && solveConstantWork(s).N < solveConstantWork(s).mg * 0.8 }
    ]
  },
  {
    id: 'm2-liftoff',
    titleTh: '2. ดึงแรงจนกล่องลอยจากพื้น',
    goalTh: 'ปรับแรง $F$ และมุม $\\theta$ จนแรงแนวฉาก $N = 0$ หรือกล่องลอยตัว',
    hintTh: 'ต้องทำให้ $F\\sin\\theta \\ge mg$ (เช่น $m = 5\\,\\text{kg}$, $F = 65\\,\\text{N}$, $\\theta = 65^\\circ$)',
    solveExplanationTh: 'เมื่อองค์ประกอบแนวดิ่ง F sinθ = 65·sin65° ≈ 58.9 N มากกว่าน้ำหนัก mg ≈ 49–50 N แรงแนวฉาก N จึงลดเป็นศูนย์ กล่องลอยพ้นพื้นและไม่มีแรงเสียดทาน fk',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 65, pullAngleDeg: 65, muK: 0.30 },
    checks: [
      { label: '$F\\sin\\theta \\ge mg$ (กล่องลอยตัว)', test: (s) => solveConstantWork(s).isLifted }
    ]
  },
  {
    id: 'm3-variable-area',
    titleTh: '3. พิสูจน์พื้นที่ใต้กราฟ $F(x) = \\Delta E_k$',
    goalTh: 'เลือกโหมด 1B แล้วลากระยะ $x$ เกิน $6.0\\,\\text{m}$ เพื่อสังเกตงานรวม',
    hintTh: 'สลับไปโหมดย่อย 1B แล้วเลื่อนตำแหน่ง $x$ ไปที่ $6.5\\,\\text{m}$ ขึ้นไป',
    solveExplanationTh: 'สำหรับแรงแปรผัน F(x) งานรวมคำนวณได้จากพื้นที่ใต้กราฟ ∫F(x) dx ซึ่งเท่ากับการเปลี่ยนแปลงพลังงานจลน์ ΔEk ของวัตถุพอดี',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1B', varProfile: 'spring', varX: 7.0, varPeakForceN: 80 },
    checks: [
      { label: 'อยู่ในโหมด 1B (กราฟ $F$-$x$)', test: (s) => s.activeMode === 'mode1' && s.mode1SubView === '1B' },
      { label: 'ตำแหน่ง $x \\ge 6.0\\,\\text{m}$', test: (s) => (s.varX ?? 0) >= 6.0 && evaluateVariableTimeline(s.varX ?? 0, s).workJ > 10 }
    ]
  },
  {
    id: 'm4-spring-launch-smooth',
    titleTh: '4. ยิงมวลขึ้นพื้นเอียงไร้แรงเสียดทาน',
    goalTh: 'ตั้งค่า $\\mu_k = 0$ บนพื้นเอียงเพื่อให้อนุรักษ์พลังงานกล 100%',
    hintTh: 'ในโหมด 2 ปรับ $\\mu_k$ ลงเป็น 0 แล้วดูความสูงสูงสุด $h_{\\max}$',
    solveExplanationTh: 'เมื่อพื้นเอียงไร้แรงเสียดทาน (μk = 0) ไม่มีความร้อนสูญเสีย พลังงานศักย์สปริง ½kx₀² จึงเปลี่ยนเป็นพลังงานศักย์โน้มถ่วง mghmax ได้ครบ 100%',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', springK: 360, springX0: 0.70, inclineDeg: 30, muK2: 0 },
    checks: [
      { label: 'อยู่ในโหมด 2 (สปริง & พื้นเอียง)', test: (s) => s.activeMode === 'mode2' },
      { label: 'ไม่มีความร้อนสูญเสีย ($\\mu_k = 0$)', test: (s) => (s.muK2 ?? 0.2) <= 0.005 && solveSpringIncline({ ...s, massKg: s.massKg2, muK: s.muK2 }).leavesSpring }
    ]
  },
  {
    id: 'm5-spring-stuck',
    titleTh: '5. ทำให้มวลหยุดค้างบนพื้นเอียงฝืด',
    goalTh: 'ปรับมุม $\\alpha$ และ $\\mu_k$ จนมวลพ้นสปริงแล้วหยุดค้าง ($\\tan\\alpha \\le \\mu_k$)',
    hintTh: 'ตั้งมุมพื้นเอียงไม่ชันมาก เช่น $\\alpha = 20^\\circ$ และ $\\mu_k = 0.50$',
    solveExplanationTh: 'ที่มุม 20° ค่า tan(20°) ≈ 0.36 ซึ่งน้อยกว่า μk = 0.50 แรงเสียดทานจึงมากพอต้านองค์ประกอบน้ำหนัก mg sinα ทำให้มวลหยุดค้างไม่ไถลกลับ',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', springK: 380, springX0: 0.75, inclineDeg: 20, muK2: 0.50, massKg2: 2.0 },
    checks: [
      { label: 'มวลหยุดค้างบนพื้นเอียง ($\\tan\\alpha \\le \\mu_k$)', test: (s) => solveSpringIncline({ ...s, massKg: s.massKg2, muK: s.muK2 }).stuckOnIncline }
    ]
  },
  {
    id: 'm6-coaster-detach',
    titleTh: '6. สังเกตรถไฟเหาะหลุดโค้ง ($< 2.5R$)',
    goalTh: 'ตั้งความสูงปล่อย $h_0$ น้อยกว่า $2.5R$ เพื่อให้รถหลุดโค้งแบบโปรเจกไทล์',
    hintTh: 'กดปุ่ม $2.0R$ หลุดโค้ง! หรือปรับแถบความสูงให้อยู่ช่วง $1.2R$–$2.4R$',
    solveExplanationTh: 'เมื่อปล่อยต่ำกว่า 2.5R พลังงานจลน์ไม่พอที่จะให้ความเร็วสู่ศูนย์กลาง v²/R ≥ g จึงทำให้แรงแนวฉาก N ลดเป็น 0 ก่อนถึงยอดห่วง และรถหลุดโค้งเป็นวิถีโปรเจกไทล์',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.0, coasterMuK: 0 },
    checks: [
      { label: 'อยู่ในโหมด 3 (รางโค้ง & ห่วงตีลังกา)', test: (s) => s.activeMode === 'mode3' },
      { label: 'รถหลุดโค้ง ($N = 0$ ก่อนยอดห่วง)', test: (s) => solveCoasterTrack({ radiusM: s.coasterR, hRatio: s.coasterHRatio, massKg: s.coasterMassKg, muK: s.coasterMuK, g: s.g }).detached }
    ]
  },
  {
    id: 'm7-coaster-critical',
    titleTh: '7. พิสูจน์ความสูงวิกฤต $h_0 = 2.5R$',
    goalTh: 'ตั้งความสูงปล่อย $h_0 = 2.5R$ พอดี ($\\mu_k = 0$) เพื่อได้ $N_{\\mathrm{top}} = 0$',
    hintTh: 'กดปุ่ม $2.5R$ วิกฤต และสังเกต FBD ที่ยอดห่วง',
    solveExplanationTh: 'จาก mgh₀ = mg(2R) + ½mvtop² และ mvtop²/R = mg จะได้ความสูงปล่อยวิกฤต h₀ = 2R + 0.5R = 2.5R พอดีโดยที่แรงแนวฉาก Ntop = 0',
    startPatch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 1.8, coasterMuK: 0 },
    solvePatch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.5, coasterMuK: 0 },
    checks: [
      { label: 'อยู่ในโหมด 3 และ $h_0/R = 2.50$ (±0.05), $\\mu_k = 0$', test: (s) => s.activeMode === 'mode3' && Math.abs((s.coasterHRatio ?? 0) - 2.5) <= 0.05 && (s.coasterMuK ?? 0) <= 0.005 },
      { label: 'ผ่านยอดห่วงได้ด้วย $v_{\\mathrm{top}} = \\sqrt{gR}$', test: (s) => solveCoasterTrack({ radiusM: s.coasterR, hRatio: s.coasterHRatio, massKg: s.coasterMassKg, muK: s.coasterMuK, g: s.g }).completesLoop }
    ]
  },
  {
    id: 'm8-winch-terminal',
    titleTh: '8. ออกแบบมอเตอร์กว้าน $v_{\\max} \\ge 4\\,\\text{m/s}$',
    goalTh: 'ปรับกำลังไฟฟ้าขาเข้า $P_{\\mathrm{in}}$, ประสิทธิภาพ $\\eta$ หรือมวล $m$ จนความเร็วปลาย $v_{\\max} \\ge 4.0\\,\\text{m/s}$',
    hintTh: 'จาก $P_{\\mathrm{out}} = \\eta P_{\\mathrm{in}} = Fv$ เมื่อเพิ่ม $P_{\\mathrm{in}}$, เพิ่ม $\\eta$ หรือลดมวล $m$ จะทำให้ $v_{\\max}$ สูงขึ้น',
    solveExplanationTh: 'เมื่อมอเตอร์ทำงานด้วยกำลังไฟฟ้าขาเข้า Pin และประสิทธิภาพ η กำลังเชิงกลขาออก Pout = η·Pin ทำให้ความเร็วเพิ่มขึ้นจนแรงดึง F = Pout/v เท่ากับน้ำหนัก mg ได้ความเร็วปลาย vmax = η·Pin/(mg) ≥ 4.0 m/s',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4A', hoistMassKg: 40, hoistPMaxW: 2000, motorEffPct: 80, hoistAngleDeg: 90, hoistMuK: 0 },
    checks: [
      { label: 'อยู่ในโหมด 4 (กำลัง & มอเตอร์กว้าน)', test: (s) => s.activeMode === 'mode4' },
      { label: '$v_{\\max} \\ge 4.0\\,\\text{m/s}$', test: (s) => solvePowerHoist({ massKg: s.hoistMassKg, pMaxW: s.hoistPMaxW, motorEffPct: s.motorEffPct, angleDeg: s.hoistAngleDeg, muK: s.hoistMuK, g: s.g }).vMax >= 4.0 }
    ]
  }
];

export function evaluateMission(id, state = {}) {
  const mission = LAB_MISSIONS.find((m) => m.id === id);
  if (!mission) return null;
  const checks = mission.checks.map((c) => ({
    label: c.label,
    pass: Boolean(c.test(state))
  }));
  return {
    id: mission.id,
    checks,
    completed: checks.every((c) => c.pass)
  };
}
