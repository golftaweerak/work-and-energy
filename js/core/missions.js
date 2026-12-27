/**
 * 8 Auto-Checked Interactive Missions for Work & Energy 3D Lab
 * Zero institutional abbreviations, zero emojis.
 */

import { solveConstantWork, evaluateVariableTimeline } from './physics-work.js?v=7';
import { solveSpringIncline } from './physics-spring-incline.js?v=7';
import { solveCoasterTrack } from './physics-coaster.js?v=7';
import { solvePowerHoist } from './physics-power.js?v=7';

export const LAB_MISSIONS = [
  {
    id: 'm1-angle-reduce-fk',
    titleTh: '1. เพิ่มมุม $\\theta$ เพื่อลดแรงเสียดทาน',
    goalTh: 'ตั้งมุมดึง $\\theta$ ช่วง 20°–35° เพื่อลด $N$ และ $f_k$ บนพื้น $\\mu_k = 0.50$',
    hintTh: 'เมื่อ $F\\sin\\theta$ เพิ่มขึ้น แรงแนวฉาก $N = mg - F\\sin\\theta$ จะลดลง ทำให้ $f_k$ ลดลงตาม',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', massKg: 5, pullForceN: 32, pullAngleDeg: 27, muK: 0.50 },
    checks: [
      { label: 'อยู่ในโหมด 1A (งานแรงคงตัว)', test: (s) => s.activeMode === 'mode1' && (s.mode1SubView || '1A') === '1A' },
      { label: 'มุมดึง $\\theta$ ใกล้ค่าคุ้มแรง 20°–35°', test: (s) => (s.pullAngleDeg ?? 0) >= 20 && (s.pullAngleDeg ?? 0) <= 35 && solveConstantWork(s).N < solveConstantWork(s).mg * 0.8 }
    ]
  },
  {
    id: 'm2-liftoff',
    titleTh: '2. ดึงแรงจนกล่องลอยจากพื้น',
    goalTh: 'ปรับแรง $F$ และมุม $\\theta$ จนแรงแนวฉาก $N = 0$ หรือกล่องลอยตัว',
    hintTh: 'ต้องทำให้ $F\\sin\\theta \\ge mg$ (เช่น $m = 5\\,\\text{kg}$, $F = 65\\,\\text{N}$, $\\theta = 65^\\circ$)',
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
    solvePatch: { activeMode: 'mode3', mode3SubView: '3A', coasterHRatio: 2.5, coasterMuK: 0 },
    checks: [
      { label: '$h_0/R = 2.50$ (±0.05) และ $\\mu_k = 0$', test: (s) => Math.abs((s.coasterHRatio ?? 0) - 2.5) <= 0.05 && (s.coasterMuK ?? 0) <= 0.005 },
      { label: 'ผ่านยอดห่วงได้ด้วย $v_{\\mathrm{top}} = \\sqrt{gR}$', test: (s) => solveCoasterTrack({ radiusM: s.coasterR, hRatio: s.coasterHRatio, massKg: s.coasterMassKg, muK: s.coasterMuK, g: s.g }).completesLoop }
    ]
  },
  {
    id: 'm8-winch-terminal',
    titleTh: '8. ออกแบบมอเตอร์กว้าน $v_{\\max} \\ge 4\\,\\text{m/s}$',
    goalTh: 'ปรับกำลังมอเตอร์ $P_{\\max}$ หรือมวล $m$ จนความเร็วปลาย $v_{\\max} \\ge 4.0\\,\\text{m/s}$',
    hintTh: 'จาก $P = Fv$ เมื่อเพิ่มกำลัง $P_{\\max}$ หรือลดมวล $m$ จะทำให้ $v_{\\max}$ สูงขึ้น',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4A', hoistMassKg: 40, hoistPMaxW: 2000, hoistAngleDeg: 90, hoistMuK: 0 },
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
