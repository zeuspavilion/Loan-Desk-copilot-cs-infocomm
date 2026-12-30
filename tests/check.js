const assert = require('node:assert/strict');
const fs = require('node:fs');
const {review} = require('../engine');
const cases = require('../data/cases');
const expected = fs.readFileSync(__dirname+'/expected.csv','utf8').trim().split(/\r?\n/).slice(1);
for(const row of expected){
  const [id,outcome]=row.split(',');
  assert.equal(review(cases.find(f=>f.id===id)).outcome,outcome,id);
}
const first=review(cases[0]);
assert.equal(first.emi.toFixed(2),'9414.69');
assert.equal(first.existing,4000);
assert.equal(first.average,63680);
assert.ok(Math.abs(review({...cases[0],rate:0}).emi-200000/24)<1e-8);
assert.equal(review({...cases[0],months:0}).outcome,'Refer');
console.log('10 case outcomes and 5 calculation / validation checks passed.');

