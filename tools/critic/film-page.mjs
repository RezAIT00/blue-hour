// Runs in the game page. Replay the run-in and all earlier frames on each
// turn so that smoothing, temporal effects and S1 have the same history.
export async function captureTurn({ film, budget, limit }) {
  const h = window.__bluehour, e = h.engine;
  const track = [], began = performance.now(), first = film.done;
  let done = first, seamHash;
  const put = async (file, body) => {
    const reply = await fetch('/__save/'+file, { method: 'POST', body });
    if (!reply.ok) throw new Error(await reply.text());
  };
  for (let i = -film.trim; i < film.count; ++i) {
    if (performance.now() - began >= budget || done - first >= limit) break;
    await e.chunks.settled();
    window.__criticFrame=i+film.trim;
    if (i >= first || (first && i === first-1)) {
      const frame = await h.capture('image/jpeg', 0.97, 1/60);
      if (i < first) {
        seamHash = h.stateHash();
        if (seamHash !== film.hash) throw new Error('Run differs at the resume point, frame '+i);
        await put('seam.jpg', frame);
      } else {
        await put(String(i).padStart(6, '0')+'.jpg', frame);
        done++;
      }
    } else await h.step(1);
    const insert=film.insert && window.__criticFrame>=film.insert.first && window.__criticFrame<film.insert.back;
    if (!!insert !== (window.__criticInsert===window.__criticFrame)) throw new Error('Camera edit failed at '+i);
    if (i < 0) continue;
    const c = e.camera, r = e.ctx.courier, o = e.ctx.originOffset;
    track.push([i, e.clock.info.time, r.distance, r.speed, r.altitude, r.mode, e.ctx.run.phase,
      c.position.x-o.x, c.position.y-o.y, c.position.z-o.z,
      c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w, c.fov, insert ? film.insert.spec.name:'game']);
  }
  if (done === first) throw new Error('No progress inside the turn. Use a shorter take.');
  return { done, hash: h.stateHash(), inputs: h.inputLog(), track, events: h.eventLog(), seamHash,
    steps: e.clock.info.frame, phase: e.ctx.run.phase, late: h.perf().latePipelineCount };
}

