import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from '../lib/check.mjs';
import { git } from '../lib/view.mjs';
import { read, root } from './site.mjs';
import { nestedBytes } from './metrics.mjs';

const MB = 1048576;
const n = (x) => Number(x.toFixed(4));
const status = (test) => test == null ? 'not run' : test ? 'holds' : 'does not hold';
const outcome = (xs) => xs.includes(false) ? false : xs.every((x) => x === true) ? true : null;
const max = (arr,key) => Math.max(...arr.map(key));
const escaped = (s) => String(s).replaceAll('|','\\|').replaceAll('\n',' ');

export async function table({ build, here, limits:L }) {
  const { files, revision } = build;
  const get = (name) => {
    const file = path.join(here,name);
    if (!fs.existsSync(file)) return null;
    const data = read(file);
    if (data.revision !== revision) throw new Error('Mixed commits in '+name);
    return data;
  };
  const plays = fs.existsSync(here) ? fs.readdirSync(here).filter((s) => /^play-.*\.json$/.test(s)).map(get) : [];
  const web = get(L.webFile ?? 'web.json'), streets = get('streets.json'), review = get('review.json')?.checks ?? {};
  // A deterministic diagnostic explains the writer but is never a timing sample.
  const traces = fs.existsSync(here) ? fs.readdirSync(here).filter((s) => /^transfers-\d+-\d+\.json$/.test(s))
    .map(get).filter((r) => r.background?.length === 0 && r.hz === 60 && r.peak?.bytes > 0) : [];
  const rows = [];
  const row = (name,test,detail) => { rows.push({ name, status:status(test), detail }); return test; };
  // For judgments, accept only a dated, cited observation on this build.
  const manual = (name,detail) => {
    const r = review[name];
    if (!r) return row(name,null,detail);
    if (typeof r.passed !== 'boolean' || !r.evidence || !r.date || !r.detail) throw new Error('Incomplete review for '+name);
    return row(name,r.passed,r.detail+' · '+r.date+' · '+r.evidence);
  };
  process.env.BLUEHOUR_MAIN = revision;
  const result = await check(root,undefined);
  if (result.view.head !== revision) throw new Error('Checked wrong commit');
  const problems = [...result.mine,...result.inherited];
  const faults = (kind) => problems.filter((p) => p.kind === kind).length;
  const from = (name) => JSON.parse(git(root,['show',revision+':'+name]));
  const pkg = from('package.json'), versions = { ...pkg.dependencies, ...pkg.devDependencies };
  const pins = Object.values(versions).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).length;
  row('4 · TypeScript strict, three.js, Vite', from('tsconfig.json').compilerOptions.strict && !faults('types') && pins === Object.keys(versions).length,
    pins+'/'+Object.keys(versions).length+' pinned, three '+versions.three+', Vite '+versions.vite+', '+faults('types')+' type errors');
  row('4 · Module boundaries', !faults('rules'), faults('rules')+' source lint errors');
  row('Tests', result.ok && result.tests>0, result.tests+' tests, '+faults('tests')+' failures');
  const cases = web?.cases ?? [], count = L.windows.length*L.backends.length;
  const complete = cases.length === count && L.windows.every(([w,h]) => L.backends.every((backend) => cases.some((r) => r.backend===backend && r.width===w && r.height===h)));
  const ok = cases.filter((r) => r.ok).length;
  const webValid = outcome([ok===cases.length, complete ? true : null,
    web?.files != null ? web.files===files.length && !web.bad.length && !web.missing.length : null]);
  const detail = ok+'/'+count+' contexts, '+(web?.files ?? 0)+'/'+files.length+' files fetched, '+(web?.missing?.length ?? 0)+' missing at /one/more/';
  row('4 · WebGPU High and WebGL2 Low',webValid,detail);
  const replay = cases.filter((r) => r.replay?.hash && r.replay.hash === r.replay.replay && r.replay.dt === 1/120 && r.replay.distance>0);
  const states = new Set(replay.map((r) => r.replay.hash));
  row('4 · Fixed step and replay', complete ? replay.length===count && states.size===1 : null,
    replay.length+'/'+count+' matching replays at 120 Hz, '+states.size+' distinct replay hash'+(states.size===1?'':'es'));
  manual('4 · No allocation per picture','0 allocator traces');
  manual('4 · Node materials','0 visual shader audits');
  const measured = cases.filter((r) => r.ok).map(nestedBytes).filter(Number.isFinite);
  const rootLoads = plays.filter((r) => r.ok && r.prefix==='/').map((r) => r.bootBytes).filter(Number.isFinite);
  const first = Math.max(0,...measured,...rootLoads)/MB;
  const large = max(files,(f) => f.bytes)/MB, whole = files.reduce((s,f) => s+f.bytes,0)/MB;
  row('4 · Maximum first load', first>L.firstMB ? false : complete && measured.length===count && first>0 ? true : null,
    n(first)+' / '+L.firstMB+' MB, HTML + code + loading picture + first assets, '+measured.length+' valid nested loads and '+rootLoads.length+' at root');
  row('4 · Largest file',large<=L.fileMB,n(large)+' / '+L.fileMB+' MB');
  row('4 · Whole site',whole<=L.siteMB,n(whole)+' / '+L.siteMB+' MB');
  manual('4 · Rest streams behind title',n(max([{bytes:0},...cases.map((r) => r.info?.downloads.stream ?? {bytes:0})],(d) => d.bytes)/MB)+' MB streamed, title timing not checked');
  const secrets = [os.userInfo().username,os.hostname(),os.homedir(),root].filter((s) => s.length>=3).map((s) => s.toLowerCase());
  const leaks = files.filter((f) => {
    const bytes = fs.readFileSync(path.join(build.site,f.name));
    const txt = (f.name+'\n'+bytes.toString('latin1')).toLowerCase();
    return secrets.some((s) => txt.includes(s) || bytes.includes(Buffer.from(s,'utf16le'))) || /[a-z]:[\\/]+users[\\/]+/.test(txt);
  });
  row('4 · Local paths or account in build', !leaks.length, leaks.length+' / '+files.length+' files flagged');
  manual('4 · Person names outside credits','0 manual name audits');
  const high = plays.filter((r) => r.valid && r.quality==='high' && r.seconds>=60);
  const held = [];
  for (const q of ['high','ultra','medium','low']) {
    const runs = plays.filter((r) => r.valid && r.quality===q && r.seconds>=60);
    const label = '4 · '+q+' ';
    const measuredMax = (metric,key,bound,unit='',requiresFull=false,countsOnly=false) => {
      // Resource counts survive a shared turn. No duration or frame-rate
      // evidence from that turn can enter a timing or Smooth verdict.
      const samples = countsOnly ? plays.filter((r) => (r.valid || r.countsValid) && r.quality===q && r.seconds>=60) : runs;
      const good = samples.map(key).filter(Number.isFinite);
      const worst = Math.max(...good);
      const full = !requiresFull || runs.some((r) => r.seconds>=L.playSeconds);
      const available = good.length>0 && good.length===samples.length;
      const test = !available ? null : worst>bound+1e-8 ? false : full ? true : null;
      const notes = good.length ? good.map((x) => n(x)).join(', ')+(samples.some((r) => !r.valid) ? ' (includes shared counts)' : '') : '0 runs';
      const upload = q==='high' && metric==='peak upload' && traces.length ? max(traces,(t) => t.peak.bytes/MB) : null;
      // A fixed-step violation is a counterexample. A clean trace alone
      // cannot certify that real-time play always stays within the limit.
      const value = row(label+metric,upload !== null && upload>bound ? false : test,
        notes+' / '+bound+' '+unit+(requiresFull?' in '+L.playSeconds+' s':'')+
        (upload !== null ? '. Separate fixed-step peak '+n(upload)+' MB' : ''));
      if (q==='high') held.push(value);
    };
    const b = L[q];
    measuredMax('GPU p95',(r) => r.gpu.p95,b.gpuP95,'ms');
    if (!b.cpuP95) continue;
    measuredMax('CPU p95',(r) => r.cpu.p95,b.cpuP95,'ms');
    measuredMax('over 16.7 ms',(r) => 100*r.over16_7,100*b.over16_7,'%');
    measuredMax('over 33 ms after 5 s',(r) => r.over33,b.over33,'pictures',true);
    measuredMax('draw calls',(r) => r.draws,b.draws,'',false,true);
    measuredMax('triangles',(r) => Math.round(r.triangles),b.triangles,'',false,true);
    measuredMax('textures',(r) => r.textureMB,b.textureMB,'MB',false,true);
    measuredMax('all tracked GPU allocations',(r) => r.peakBytes!=null && r.countedBytes===r.endBytes ? r.peakBytes/MB : null,b.textureMB,'MB',false,true);
    measuredMax('peak upload',(r) => r.uploads.maxMB,L.uploadMB,'MB',false,true);
    measuredMax('late shaders',(r) => r.latePipelineCount,L.lateShaders,'',false,true);
  }
  for (const [name,ms] of Object.entries(L.gpuSharesMs)) manual('4 · '+name,'0 runs against '+ms+' ms GPU share');
  manual('4 · Near textures','0 checks within 3 m against '+L.texelsPerMetre+' px/m and '+L.heroTexelsPerMetre+' on hero props');
  manual('4 · Soft edges and contact shadows','0 complete close-up audits');
  const split = rows.length;
  manual('Match','0 / '+L.match+' pairs judged at one second');
  manual('Up close','0 / '+L.hero+' objects at '+L.heroDistanceM+' m, 0 / '+L.stops+' stops');
  manual('Solid','0 / '+L.hits+' hits checked against '+L.penetrationCm+' cm');
  manual('Courier','0 / '+L.courierStills+' stills, 0 / '+L.slowFilms+' slow films, '+L.slideCm+' cm slide limit');
  const otherSeeds = fs.existsSync(here) ? fs.readdirSync(here).filter((s) => /^from-\d+$/.test(s)).map((s) => get(path.join(s,'streets.json'))).filter(Boolean) : [];
  const sets = [streets,...otherSeeds].filter(Boolean);
  if (sets.some((s) => s.metres !== L.metres || String(s.grey) !== String(sets[0].grey))) throw new Error('Routes used inconsistent geometry or distances.');
  const trials = sets.flatMap((s) => s.rows);
  if (new Set(trials.map((r) => r.seed)).size !== trials.length || trials.some((r) => !Number.isInteger(r.seed) || r.seed<1 || r.seed>L.streets)) throw new Error('Check the route ranges for overlaps and invalid seeds.');
  const initial = trials.filter((r) => r.ok).length;
  const reach = initial + trials.filter((r) => !r.ok && r.alternatives?.some((a) => a.distance>=L.metres)).length;
  const ways = reach+' / '+trials.length+' reached '+L.metres+' m ('+initial+' first attempts), target '+L.streets+' streets, '+trials.reduce((s,r) => s+r.warnings,0)+' alert events';
  const note = sets[0]?.grey?.length ? ', grey '+sets[0].grey.join(', ') : '';
  if (reach===L.streets && !note) manual('Fair',ways+'. No image proof of '+L.warningSeconds+' s visibility');
  else row('Fair',null,ways+note+'. Alert events do not prove visibility.');
  const full = high.filter((r) => r.seconds>=L.playSeconds);
  row('Smooth',outcome([...held,full.length>=L.runs ? true : null]),full.length+' / '+L.runs+' full High runs, '+high.length+' valid samples ≥60 s');
  const flights = fs.existsSync(here) ? fs.readdirSync(here).filter((s) => /^endurance-\d+\.json$/.test(s)).map(get) : [];
  const best = flights.sort((a,b) => b.seconds-a.seconds)[0];
  const sim = best ? ' CPU only, '+flights.length+' trial'+(flights.length===1?'':'s')+', longest '+n(best.seconds/60)+' min, '+n(best.samples.at(-1).metres)+' m. Post-GC heap at minute 2 and end '+n((best.samples[2] ?? best.samples[0]).heapUsed/MB)+' and '+n(best.samples.at(-1).heapUsed/MB)+' MB.' : '';
  manual('Long run','0 / '+L.botMinutes+' uninterrupted minutes rendered.'+sim);
  manual('Complete','0 / 4 input methods through all screens and reload');
  manual('Sound','0 landing checks against '+L.soundSyncMs+' ms, event coverage and clipping untested');
  row('Web',webValid,detail);
  manual('Rights','0 complete rights, likeness and in-game credit audits');
  const lines = ['# BLUE HOUR, '+revision.slice(0,12),'',
    'Production in Chromium, cold contexts at '+L.windows.map((s) => s.join('×')).join(', ')+'. MB = 1,048,576 bytes.',
    'Each timing column below lists runs separately. Individual limits describe only those samples. Smooth requires three full visible runs. Unrun counts as failed.',''];
  for (const r of plays) lines.push('- '+r.quality+' seed '+r.seed+', '+r.seconds+' s at '+(r.prefix ?? '/one/more/')+', '+r.display.frames+' intervals, '+r.over16+' above 16.7 ms, '+r.over33+' above 33 ms after 5 s, '+n(r.distance)+' m. '+(r.valid && r.seconds>=60 ? 'Counted.' : 'Excluded. '+(r.neighbours.join(', ') || 'Short or invalid.')));
  for (const t of traces) {
    lines.push('- Separate fixed-step upload diagnostic, seed '+t.seed+', '+t.seconds+' s at '+t.hz+' Hz. Peak '+n(t.peak.bytes/MB)+' MB at '+n(t.peak.metres)+' m. '+(t.frames.length===80?'At least ':'')+t.frames.length+' pictures over '+L.uploadMB+' MB. Excluded from timing.');
  }
  for (const [title,set] of [['4 · Technical rules',rows.slice(0,split)],['8 · Finished means',rows.slice(split)]]) {
    lines.push('','## '+title,'','| Check | Result | Evidence and limit |','|---|---|---|');
    for (const r of set) lines.push('| '+escaped(r.name)+' | '+r.status+' | '+escaped(r.detail)+' |');
  }
  return { revision, rows, markdown:lines.join('\n')+'\n' };
}
