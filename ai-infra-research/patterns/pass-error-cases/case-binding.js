'use strict';

const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const quoted = '"(?:[^"\\\\]|\\\\.)*"';

function readCase(folder = __dirname) {
  const manifest = JSON.parse(readFileSync(path.join(folder,'artifact-manifest.json'),'utf8'));
  const html = readFileSync(path.join(folder,'index.html'),'utf8');
  if (createHash('sha256').update(html).digest('hex') !== manifest.sha256) {
    throw new Error('Pass Error Cases snapshot does not match its manifest.');
  }
  const records = new RegExp(
    `\\{id:(${quoted}),label:(${quoted}),addresses:\\[([0-9,]+)\\],result:(${quoted}),detail:(${quoted})\\}`,
    'g'
  );
  const matches = [...html.matchAll(records)];
  const variants = Object.fromEntries(matches.map(([,id,label,addresses,result,detail])=>[
    JSON.parse(id), {label:JSON.parse(label),addresses:addresses.split(',').map(Number),
      result:JSON.parse(result),detail:JSON.parse(detail)}
  ]));
  if (matches.length !== 3 ||
      !['separate','fused','materialized'].every(id=>variants[id]?.addresses.length===4)) {
    throw new Error('The three CP-01 address records are missing or unrecognized.');
  }
  const source = html.match(/https:\/\/github\.com\/hw-native-sys\/pypto\/issues\/1723(?=")/)?.[0];
  if (!source) throw new Error('CP-01 issue provenance is missing.');
  return {manifest,variants,source};
}

function bindComparison({manifest,variants,source},variant) {
  if (variant!=='separate' && variant!=='materialized') {
    throw new RangeError('Expected a documented CP-01 proposal: '+variant);
  }
  const before = variants.fused;
  const after = variants[variant];
  const groups = record=>[...new Set(record.addresses)].map(address=>({
    address,heads:record.addresses.flatMap((value,i)=>value===address?[i]:[])
  }));
  return {
    entry:'index.html#case=CP-01&node=allocation.'+before.addresses[0],
    proposal:variant==='separate'?'拆分 mix_x scope':'仅分离 buffer',
    artifactSha256:manifest.sha256, source,
    bindings:before.addresses.map((address,head)=>({head,before:address,after:after.addresses[head]})),
    before:{...before,groups:groups(before)},
    after:{...after,groups:groups(after)},
    evidence:{addressKind:'reported-final-UB-start',hardwareRerun:false,
      byteRanges:null,liveRanges:null,firstChangingPass:null}
  };
}

module.exports = {readCase,bindComparison};
if (require.main===module) {
  try {
    console.log(JSON.stringify(bindComparison(readCase(),process.argv[2]),null,2));
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
