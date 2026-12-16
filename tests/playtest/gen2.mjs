import { writeFileSync } from 'node:fs';
import { plan, C } from '../../tools/bot.mjs';
import { keyLines } from '../../tools/gen-plays.mjs';
const stages = C.journeyStages();
const L = ['# viewport 1440x900@1','until 600 Spiral Drop','frames 30','save p-title','click ▶ Play — start the Journey','until 120 =Start','frames 10','save p-setup','click =Start'];
for (let i = 0; i < 10; i++) {
  const st = stages[i];
  const p = plan(C.toConfig(st, { mode: 'journey', allowUndo: false }));
  L.push(`# ${st.id} ${st.name} ${p.terminal && p.terminal.reason} ${p.total}`);
  L.push('until 300 =3');
  L.push(...keyLines(p.dirs));
  if (i >= 8) { L.push('frames 400', `save p-loss${i + 1}`); break; }
  L.push('until 600 Score breakdown', 'frames 20', `save p-res${i + 1}`);
  if (i < 8) L.push(`click Next: ${stages[i + 1].name}`);
}
writeFileSync('tests/playtest/desktop2.play', L.join('\n') + '\n');
console.log(L.filter(l=>l[0]=='#').join('\n'));
