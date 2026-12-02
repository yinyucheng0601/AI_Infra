const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {bind} = require('./trace-binding.js');

const files = process.argv.slice(2);
if (!files.length) throw new Error('Pass the raw Chrome Trace files in rank order.');
const ranks = files.map((file, rank) => {
  const bytes = fs.readFileSync(file);
  return bind(JSON.parse(bytes), {
    source:path.basename(file), rank, sha256:createHash('sha256').update(bytes).digest('hex')
  });
});
fs.writeFileSync(path.join(__dirname, 'data.js'), 'window.CSA_DATA=' + JSON.stringify(ranks) + ';\n');
for (const rank of ranks) console.log(rank.rank, rank.lanes.length, rank.tasks.length, rank.edges.length, rank.unresolved);
