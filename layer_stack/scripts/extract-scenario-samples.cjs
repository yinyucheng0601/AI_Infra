// Usage: node extract-scenario-samples.cjs /path/to/PyPTO3/Design
// Inputs from the performance-analysis and inference-layer-stack demo, 1ba46819.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const read = name => fs.readFileSync(path.join(process.argv[2], name), "utf8");
const source = read("inference-layer-stack/profile.js");
const encoded = read("inference-layer-stack/profile-data.js").match(/atlasProfileGzip="([^"]+)"/)[1];
const {windows,events} = JSON.parse(require("node:zlib").gunzipSync(Buffer.from(encoded,"base64")));
const end = i => events[i][0]+events[i][1];
const longest = windows.map(w=>Math.max(...w.layers.map(ids=>end(ids[5])-events[ids[0]][0])));
const windowId = longest.indexOf(Math.min(...longest));
const rows = windows[windowId].layers.map(([a,b,c,,,f])=>[end(b)-events[a][0], end(f)-events[c][0]]);
// buildAnomalyData stretches Attention to targetAttNs and shifts both MoE endpoints.
const target = Number(source.match(/targetAttNs=(\d+)/)[1]);
const ranks = JSON.parse(source.match(/ANOMALY_RANK_TIMES=(\[[^;]+\]);/)[1]);
const profile = {windowId,rows,target,ranks};
assert.equal(rows.length,43);
assert.equal(ranks.length,8);
assert(target>rows[36][0]);
const lane = JSON.parse(read("performance-analysis/result.html").split('id="lane-data">')[1].split("</script>")[0]);
const taskId="8589934645";
const devices = lane.ranks.map(rank=>{
  const index=rank.criticalPath.findIndex(t=>t.taskId===taskId);
  assert(index>0);
  const path=rank.criticalPath.slice(index-1,index+2).map(t=>t.name);
  const blocks=leaf=>rank.launches.find(t=>t.leaf===leaf && t.taskId===taskId).blocks.items
    .map(b=>[b.core,b.startUs,b.endUs,b.computeUs,b.setupUs]);
  return {rank:rank.rank,path,aic:blocks("qk_pv_aic"),aiv:blocks("qk_pv_aiv")};
});
assert.deepEqual(devices.map(d=>d.rank),["rank0","rank1"]);
const samples={profile,run:lane.run,taskId,devices};
fs.writeFileSync(path.join(__dirname,"../inference-samples.js"),
  "// Extracted by scripts/extract-scenario-samples.cjs. Original durations in ns, blocks in µs.\nwindow.InferenceSamples = "+JSON.stringify(samples)+";\n");
console.log(windowId,rows[36],target,ranks,devices.map(d=>[d.path,d.aic.length,d.aiv.length]));
