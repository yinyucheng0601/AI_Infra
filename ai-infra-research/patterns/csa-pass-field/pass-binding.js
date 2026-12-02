'use strict';

function bindPass(evidence, {callable, pass}) {
  if (!Object.hasOwn(evidence.cases, callable)) {
    throw new RangeError('Callable is not bundled in this CSA Pass Field: ' + callable);
  }
  const {scenarioId, stages} = evidence.cases[callable];
  const stage = stages.find(item => item.index === pass);
  if (!stage) throw new RangeError('Pass is not available for ' + callable + ': ' + pass);
  const params = new URLSearchParams({view:'compile',callable,pass:String(pass)});
  return {
    entry:'index.html#'+params, runId:evidence.runId, htmlSha256:evidence.htmlSha256,
    scenarioId, stage
  };
}

module.exports = {bindPass};

if (require.main === module) {
  const {createHash} = require('node:crypto');
  const {readFileSync} = require('node:fs');
  const {pathToFileURL} = require('node:url');
  const path = require('node:path');
  const [callable, pass] = process.argv.slice(2);
  try {
    const evidence = require('./pass-evidence.json');
    const html = path.join(__dirname,'index.html');
    if (createHash('sha256').update(readFileSync(html)).digest('hex') !== evidence.htmlSha256) {
      throw new Error('Pass evidence does not match the collected HTML.');
    }
    const result = bindPass(evidence,{callable,pass:Number(pass)});
    console.log(JSON.stringify({...result,entry:new URL(result.entry,pathToFileURL(html)).href},null,2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
