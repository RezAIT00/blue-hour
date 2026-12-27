// Measure parked roofs in S3's collision geometry. The worklet gets
// just a few metres per car and never imports mesh or simulation code.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const read = name=>JSON.parse(readFileSync('src/world/machines/'+name+'.json'));
const cars=read('placements'), solids=read('solids');
const output=['// node art/audio/sites.mjs. Block metres, side, roof height, half length, cover.',
  'export const roofs = ['];
for (const key of ['canalGrand','broomeSpring']) {
  const rows=[];
  for (const car of cars) if (car.block===key) {
    const roof=solids[car.name].filter(p=>p.kind==='box' && !p.part && p.b[0]>.53 &&
      p.b[2]>.4 && (p.surface==='steel' || p.surface==='cloth'))
      .sort((a,b)=>(b.a[1]+b.b[1])-(a.a[1]+a.b[1]))[0];
    assert(roof,car.name);
    const row=[car.at-Math.cos(car.yaw)*roof.a[2], Math.sign(car.x),
      car.y+roof.a[1]+roof.b[1], roof.b[2], +(roof.surface==='cloth')];
    rows.push(row.map(n=>Math.round(n*100)/100));
  }
  assert(rows.length>0 && rows.flat().every(Number.isFinite));
  rows.sort((a,b)=>a[0]-b[0]);
  output.push('  [ // '+key,...rows.map(a=>'    '+JSON.stringify(a)+','),'  ],');
  console.log(key,rows.length,'roofs,',rows.filter(r=>r[4]).length,'cloth');
}
output.push('];','');
const path='src/audio/sites.mjs', text=output.join('\n');
if (process.argv.includes('--check')) assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),text);
else writeFileSync(path,text);
