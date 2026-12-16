import { writeFileSync } from 'node:fs';
import { plan, C } from '../../tools/bot.mjs';
import { keyLines } from '../../tools/gen-plays.mjs';
const stages = C.journeyStages();
const L = ['# viewport 390x844@3','until 600 Spiral Drop','frames 30','save t-title'];
const lessonRun = (i, nm) => {
  const les = C.LESSONS[i];
  const p = plan(C.toConfig(les, { mode: 'learn', allowUndo: true }));
  L.push('touch =Learn to Play','until 120 One rule at a time','frames 10',`save l${i+1}-list`,'touch '+nm,'until 120 =Start','frames 10',`save l${i+1}-intro`,'touch =Start','until 300 =3','frames 120',`save l${i+1}-a`);
  L.push(...keyLines(p.dirs),'until 600 Score breakdown','frames 20',`save l${i+1}-res`,'touch ← Menu','until 120 Daily Drop','frames 5');
  console.log(les.id, p.terminal && p.terminal.reason);
};
lessonRun(0, '1. Rotate the Tower'); lessonRun(1, '2. Find the Gap');
L.push('touch ▶ Play — start the Journey','until 120 =Start','frames 10','save j-setup','touch =Start');
let lossDone = false;
for (let i = 0; i < 6; i++) {
  const st = stages[i];
  const cfg = () => C.toConfig(st, { mode: 'journey', allowUndo: false });
  const p = plan(cfg());
  L.push(`# ${st.id} ${st.name} ${p.terminal && p.terminal.reason} ${p.total}`);
  console.log(st.id, st.name, p.terminal && p.terminal.reason);
  L.push('until 300 =3','frames 120',`save s${i+1}-mid`);
  if (!lossDone && i >= 2) {
    const q = plan(cfg(), { force: () => 0 });
    if (q.terminal && q.terminal.reason !== 'completed') {
      lossDone = true;
      L.push(...keyLines(q.dirs),'until 600 Score breakdown','frames 20',`save s${i+1}-loss`,'touch =Retry','until 300 =3','frames 120',`save s${i+1}-retry`);
    }
  }
  L.push(...keyLines(p.dirs),'until 600 Score breakdown','frames 20',`save s${i+1}-res`);
  if (i < 5) L.push(`touch Next: ${stages[i + 1].name}`);
}
L.push('touch ← Menu','until 120 Daily Drop','frames 10','touch =Balls','until 120 A look is only a coat of paint','frames 10','save balls');
writeFileSync('tests/playtest/phone6.play', L.join('\n') + '\n');
