import { writeFileSync } from 'node:fs';
import { plan, C } from '../../tools/bot.mjs';
import { keyLines } from '../../tools/gen-plays.mjs';
const stages = C.journeyStages();
const L = ['# viewport 1440x900@1','until 600 Spiral Drop','frames 30','save p-title','click =Balls','until 120 A look is only a coat of paint','frames 10','save p-balls','click ← Back','until 120 Daily Drop','click ▶ Play — start the Journey','until 120 =Start','frames 10','save p-setup','click =Start'];
for (let i = 0; i < 12; i++) {
  const st = stages[i];
  const p = plan(C.toConfig(st, { mode: 'journey', allowUndo: false }));
  L.push(`# ${st.id} ${st.name} ${p.terminal && p.terminal.reason} ${p.total}`);
  L.push('until 300 =3','frames 120',`save p-mid${i+1}`);
  L.push(...keyLines(p.dirs));
  if (i >= 11) { L.push('frames 400', `save p-end${i + 1}`); break; }
  L.push('until 600 Score breakdown', 'frames 20', `save p-res${i + 1}`);
  L.push(`click Next: ${stages[i + 1].name}`);
}
writeFileSync('tests/playtest/desktop3.play', L.join('\n') + '\n');
console.log(L.filter(l=>l[0]=='#').join('\n'));
