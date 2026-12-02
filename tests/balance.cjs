const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateBalances, usesFrozenFunds, transactionPresentation } = runInNewContext(readFileSync(resolve(__dirname, '../balance.js'), 'utf8') + '\n;({ calculateBalances, usesFrozenFunds, transactionPresentation })');
const row = (tipe, nominal) => ({ tipe, nominal });
const ledger = [row('pemasukan', '1000000'), row('pengeluaran', 100000), row('bekukan', 300000)];
test('freeze only reallocates funds; income and expenses are unchanged', () => {
    assert.equal(JSON.stringify(calculateBalances(ledger)), JSON.stringify({ income: 1000000, expense: 100000, total: 900000, frozen: 300000, available: 600000 }));
});
test('freezing all available funds works but overspending frozen funds does not', () => {
    assert.equal(usesFrozenFunds([...ledger, row('bekukan', 600000)]), false);
    assert.equal(usesFrozenFunds([...ledger, row('bekukan', 600001)]), true);
    assert.equal(usesFrozenFunds([...ledger, row('pengeluaran', 600001)]), true);
});
test('deleting a freeze releases its allocation; legacy negative balance is preserved', () => {
    assert.equal(calculateBalances(ledger.slice(0, 2)).available, 900000);
    assert.equal(usesFrozenFunds([row('pengeluaran', 100)]), false);
    assert.equal(calculateBalances([]).available, 0);
});
test('freeze presentation is not an expense', () => {
    assert.equal(transactionPresentation('bekukan').label, 'Bekukan');
    assert.equal(transactionPresentation('bekukan').sign, '');
});
