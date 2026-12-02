const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const training=path.resolve(__dirname,'..');
const configs=require('./validation-configs.json');
const read=file=>fs.readFileSync(file,'utf8');
const binding=path.join(__dirname,'coordinate-binding.js');
const planner=path.join(__dirname,'planner.js');
function requireFromEntry(entry,files){
  const html=read(entry);
  const scripts=[...html.matchAll(/<script src="([^"]+)"/g)]
    .map(m=>path.resolve(path.dirname(entry),m[1].split('?')[0]));
  const box=vm.createContext({});
  box.window=box;
  let previous=-1;
  for(const file of files){
    const index=scripts.indexOf(file);
    assert(index>previous,file+' is missing or loaded out of order in '+entry);
    previous=index;
    vm.runInContext(read(file),box);
  }
  return box;
}
const graph=requireFromEntry(path.join(training,'index.html'),[
  path.join(training,'graph-model.js'),binding,planner,path.join(training,'rank-model.js')]);
const atlas=path.resolve(training,'../npu-memory-atlas/variants');
const atlasModel=path.join(atlas,'index_comm/rank-model.js');
const hosts=['index_comm.html','index_training.html']
  .map(file=>requireFromEntry(path.join(atlas,file),[binding,atlasModel]));
const p=configs.projection;
for(const c of configs.cases){
  const params={tp:c.tp,ep:c.ep,experts:8,sp:false,ffn:'moe'};
  const preview=vm.runInContext('trainingRankState(8,'+JSON.stringify(params)+')',graph);
  assert.equal(preview.config.worldSize,p.worldSize);
  const projected=hosts.map(host=>{
    const atlas=host.RankAtlasModel;
    const input={...atlas.baseline,tp:c.tp,ep:c.ep,pp:p.pp,cp:p.cp,dp:p.worldSize/c.tp,
      layers:1,experts:8,topk:2};
    assert(atlas.validate(input).ok);
    assert.equal(atlas.world(input),p.worldSize);
    return Array.from({length:p.worldSize},(_,i)=>({rank:atlas.rank(i,input),shard:atlas.parameterShard(input,i,3)}));
  });
  assert.deepEqual(JSON.stringify(projected[0]),JSON.stringify(projected[1]));
  for(const record of preview.ranks){
    const i=record.id;
    const tp=Math.floor(i/c.tp)*c.tp;
    const epBlock=Math.floor(i/(c.tp*c.ep))*c.tp*c.ep;
    const ep=Array.from({length:c.ep},(_,k)=>epBlock+k*c.tp+i%c.tp);
    assert.deepEqual(Array.from(record.tpGroup),Array.from({length:c.tp},(_,k)=>tp+k));
    assert.deepEqual(Array.from(record.epPeers),ep);
    assert.equal(record.experts[0],Math.floor(i/c.tp)%c.ep*2);
    for(const view of projected){
      assert.equal(view[i].rank.tp,i%c.tp);
      assert.equal(view[i].shard.start,record.experts[0]);
      assert.equal(view[i].shard.end,record.experts.at(-1)+1);
    }
  }
}
const baseline=hosts[0].RankAtlasModel.baseline;
assert.equal(hosts[0].RankAtlasModel.rank(2,baseline).pp,0);
const alt=graph.TrainingRankPatternPlanner.enumerateRanks({dimensions:{tp:2,pp:4,cp:1,ep:8,edp:2}});
assert.equal(alt[2].pp,1);
assert.equal(alt.length,128);
console.log('Training: all three official entries load one coordinate binding; two sourced TP/EP tuples, group membership, expert shards and distinct host rank orders passed');
