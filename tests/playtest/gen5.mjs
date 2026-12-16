import { writeFileSync } from 'node:fs';
import { plan, C } from '../../tools/bot.mjs';
import { keyLines } from '../../tools/gen-plays.mjs';
const stages = C.journeyStages();
const L = ['# viewport 1440x900@1','until 600 Spiral Drop','frames 30','save t-title','click ▶ Play — start the Journey','until 120 =Start','frames 10','save j-setup','click =Start'];
let lossDone = false;
const run = (st, mode, tag, tryLoss) => {
  const cfg = () => C.toConfig(st, { mode, allowUndo: false });
  const p = plan(cfg());
  console.log(st.id, st.name, p.terminal && p.terminal.reason, p.total);
  L.push('until 300 =3','frames 120',`save ${tag}-mid`);
  if (tryLoss) {
    const q = plan(cfg(), { force: () => 0 });
    if (q.terminal && q.terminal.reason !== 'completed') {
      lossDone = true;
      L.push(...keyLines(q.dirs),'until 600 Score breakdown','frames 20',`save ${tag}-loss`,'click =Retry','until 300 =3','frames 120',`save ${tag}-retry`);
    }
  }
  L.push(...keyLines(p.dirs),'until 600 Score breakdown','frames 20',`save ${tag}-res`);
};
for (let i = 0; i < 5; i++) {
  run(stages[i], 'journey', 's' + (i + 1), i >= 2 && !lossDone);
  if (i < 4) L.push(`click Next: ${stages[i + 1].name}`);
}
L.push('click ← Menu','until 120 Daily Drop','frames 10','click ▶ Play — start the Journey','until 120 =Start','frames 10','save rep-setup','click =Start');
run(stages[0], 'journey', 'rep', false);
L.push('click ← Menu','until 120 Daily Drop','frames 10','click =Challenges','until 120 Constrained goals','frames 10','save ch-list');
const ch = C.CHALLENGES.find(c => c.id === 'c-deep');
L.push('click The Long Drop','until 120 =Start','frames 10','save ch-setup','click =Start');
run(ch, 'challenge', 'ch', false);
L.push('click ← Menu','until 120 Daily Drop','frames 10','click =Challenges','until 120 Constrained goals','click Tower Chain','until 120 =Start','click =Start','until 300 =3','frames 200','save chain-a','hold ArrowRight','frames 300','release ArrowRight','save chain-b','hold ArrowLeft','frames 600','release ArrowLeft','frames 300','save chain-c','until 3000 Score breakdown','save chain-res');
writeFileSync('tests/playtest/desktop5.play', L.join('\n') + '\n');
