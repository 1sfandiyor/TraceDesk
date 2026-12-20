// Run from the repository root. Check the same cases in the Python and JS scorers.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const DATA=Object.fromEntries(['model','metrics','queue'].map(k=>[k,JSON.parse(fs.readFileSync('artifacts/'+k+'.json'))]));
const js=fs.readFileSync('web/desk.js','utf8').split('\ninit();')[0];
const context={DATA,URLSearchParams, location:{search:''}};
const results=vm.runInNewContext(js+'\ncases.slice().reverse()',context);
const input=DATA.queue.map(({truth,...r})=>JSON.stringify(r)).join('\n');
const output=execFileSync('python',['-m','tracedesk.replay'],{input,encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s));
assert.equal(results.length,output.length);
for(const [i,o] of output.entries()){
  const x=results[i];
  assert.equal(o.id,x.id);
  assert.equal(o.signals.join(),x.flags.join());
  assert.ok(Math.abs(x.p-o.score)<1e-10);
}
console.log(results.length+' fixture scores and rule sets agree.');
