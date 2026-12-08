// Lightweight DOM integration; uses the real HTML and scripts, not live Supabase.
const { parseHTML } = require('linkedom');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createContext, runInContext } = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const read = name => readFileSync(path.resolve(__dirname, '..', name), 'utf8');

test('dashboard, save form, report and release share the same ledger', async () => {
    const { window, document } = parseHTML(read('index.html'));
    const { get: getValue } = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value');
    Object.defineProperty(window.HTMLSelectElement.prototype, 'value', { get: getValue, set(value) {
        for (const option of this.options) option.toggleAttribute('selected', option.value === value);
    }});
    const user = { id: 'test' };
    const rows = [{ id: '1', tipe: 'pemasukan', nominal: 1000000, user_id: user.id }, { id: 'other', tipe: 'pemasukan', nominal: 5000000, user_id: 'other' }];
    const alerts = [];
    let rpcCalls = 0;
    const sb = { async rpc(name, { p_id, p_amount, p_expected_frozen }) {
        rpcCalls++;
        assert.equal(name, 'spend_frozen_balance');
        const row = rows.find(r => r.id === p_id && r.user_id === user.id && r.tipe === 'bekukan');
        assert.equal(row.nominal, p_expected_frozen);
        row.nominal -= p_amount;
        const expense = { ...row, id: 'spent', nominal: p_amount, tipe: 'pengeluaran' };
        rows.unshift(expense);
        return { data: expense.id, error: null };
    }, auth: { getUser: async () => ({ data: { user } }) }, from(table) {
        let id, owner, type, expected, action = 'read', records;
        return { select() { return this; }, eq(key, val) { if (key === 'user_id') owner = val; else if (key === 'tipe') type = val; else if (key === 'nominal') expected = val; else id = val; return this; }, order() { return this; }, range() { return this; },
            insert(val) { action = 'insert'; records = val; return this; }, delete() { action = 'delete'; return this; }, update(val) { action = 'update'; records = val; return this; },
            then(resolve) {
                if (action === 'insert') rows.unshift(...records.map(row => ({ ...row, id: String(rows.length + 1) })));
                const index = rows.findIndex(row => row.id === id && row.user_id === owner && row.tipe === type && (expected === undefined || row.nominal === expected));
                if (index !== -1 && action === 'delete') rows.splice(index, 1);
                if (index !== -1 && action === 'update') Object.assign(rows[index], records);
                const data = action === 'delete' || action === 'update' ? (index < 0 ? [] : [{ id }])
                    : table === 'transactions' ? rows.filter(row => row.user_id === owner) : [];
                resolve({ data, error: null });
            }
        };
    }};
    const Chart = class { destroy() {} };
    const context = createContext({ window, document, Chart, alert: text => alerts.push(text), console, setTimeout, clearTimeout });
    window.window = window;
    const run = script => runInContext(script, context);
    run(read('balance.js'));
    context.fixtureDb = sb;
    run('const sb = fixtureDb;');
    const app = read('app.js');
    run(app.slice(app.indexOf('let appInitialized = false;'), app.indexOf('// === GLOBAL ADVANCED HISTORY FILTER LOGIC ===')));
    run(read('index.html').match(/function updateFormType\(type\) \{[\s\S]*?(?=        let numpadValue)/)[0]);
    context.closeTransactionModal = () => {};
    context.closeDeleteConfirmModal = () => {};
    context.closeDetailPage = () => {};
    const get = id => document.getElementById(id);
    const digits = id => Number(get(id).textContent.replace(/\D/g, ''));
    await run('initApp()');
    assert.deepEqual([...document.querySelectorAll('[name=tipe_numpad] + span')].map(el => el.textContent), ['Pengeluaran', 'Penerimaan', 'Bekukan']);
    assert.equal(digits('availableBalance'), 1000000);
    run("updateFormTypeNumpad('bekukan')");
    assert.equal(get('freezeHint').hidden, false);
    get('nominal').value = '300000';
    get('saveTransactionBtn').click();
    await new Promise(setImmediate);
    assert.equal(rows[0].tipe, 'bekukan');
    assert.equal(digits('totalSaldo'), 1000000);
    assert.equal(digits('frozenBalance'), 300000);
    assert.equal(digits('availableBalance'), 700000);
    assert.equal(digits('summaryPengeluaran'), 0);
    await run('initApp()');
    assert.equal(digits('frozenBalance'), 300000);
    run("updateFormTypeNumpad('pengeluaran')");
    get('nominal').value = '700001';
    get('saveTransactionBtn').click();
    await new Promise(setImmediate);
    assert.match(alerts.pop(), /Saldo tersedia tidak cukup/);
    assert.equal(rows.length, 3);
    get('frozenBalanceItems').querySelector('button').click();
    assert.equal(get('detailTypeBadge').textContent, 'Bekukan');
    get('detailDeleteBtn').click();
    assert.equal(get('btnConfirmDeleteAction').textContent, 'Kembalikan Saldo');
    get('btnConfirmDeleteAction').click();
    await new Promise(setImmediate);
    assert.equal(digits('frozenBalance'), 0);
    assert.equal(digits('availableBalance'), 1000000);
    run("updateFormTypeNumpad('bekukan')");
    get('nominal').value = '200000';
    get('saveTransactionBtn').click();
    await new Promise(setImmediate);
    const frozenId = rows[0].id;
    get('frozenBalanceItems').querySelector('button').click();
    get('detailEditBtn').click();
    assert.equal(get('editFrozenLabel').hidden, false);
    assert.equal(get('editTypeOptions').style.display, 'none');
    get('editPageTxType').value = 'pengeluaran';
    get('editPageAmount').value = '1000001';
    await window.submitEditForm();
    assert.match(alerts.pop(), /Saldo tersedia tidak cukup/);
    assert.equal(rows[0].nominal, 200000);
    get('editPageAmount').value = '225000';
    get('editPageDescription').value = 'Dana cadangan';
    await window.submitEditForm();
    assert.equal(rows[0].tipe, 'bekukan');
    assert.equal(rows[0].deskripsi, 'Dana cadangan');
    assert.equal(digits('frozenBalance'), 225000);
    assert.equal(digits('availableBalance'), 775000);
    assert.equal(digits('totalSaldo'), 1000000);
    get('detailSpendBtn').onclick();
    assert.equal(get('btnConfirmDeleteAction').textContent, 'Jadikan Pengeluaran');
    const amount = get('frozenExpenseAmount');
    assert.equal(amount.value, '225000');
    for (const invalid of ['0', '-1', '225001', '1.25']) {
        amount.value = invalid;
        get('btnConfirmDeleteAction').click();
        assert.equal(amount.getAttribute('aria-invalid'), 'true');
    }
    assert.equal(rpcCalls, 0);
    amount.value = '100000';
    amount.dispatchEvent(new window.Event('input'));
    assert.match(get('frozenExpenseRemaining').textContent, /125\.000/);
    get('btnConfirmDeleteAction').click();
    await new Promise(setImmediate);
    assert.equal(rpcCalls, 1);
    assert.equal(rows.find(row => row.id === frozenId).tipe, 'bekukan');
    assert.equal(rows.length, 4);
    assert.equal(digits('frozenBalance'), 125000);
    assert.equal(digits('availableBalance'), 775000);
    assert.equal(digits('totalSaldo'), 900000);
    assert.equal(digits('summaryPengeluaran'), 100000);

    // Dates are calendar-month boundaries in the same local timezone used by the app.
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const tx = (id, tipe, nominal, date) => ({ id, tipe, nominal, created_at: new Date(date).toISOString(), user_id: user.id });
    rows.splice(0, rows.length,
        tx('current-income', 'pemasukan', 10000, start),
        tx('current-expense', 'pengeluaran', 3000, +next - 1),
        tx('previous-income', 'pemasukan', 40000, +start - 1),
        tx('previous-expense', 'pengeluaran', 7000, +start - 1),
        tx('future-expense', 'pengeluaran', 8000, next),
        tx('frozen', 'bekukan', 1500, start)
    );
    await run('initApp()');
    const month = get('dashboardSummaryMonth');
    const all = get('dashboardSummaryAll');
    assert.equal(month.getAttribute('aria-pressed'), 'true');
    assert.equal(digits('headerPemasukan'), 10000);
    assert.equal(digits('headerPengeluaran'), 3000);
    const snapshot = ['totalSaldo', 'availableBalance', 'frozenBalance', 'summaryPemasukan', 'summaryPengeluaran', 'historyTableBody'].map(id => get(id).textContent);
    all.click();
    assert.equal(all.getAttribute('aria-pressed'), 'true');
    assert.equal(month.getAttribute('aria-pressed'), 'false');
    assert.equal(digits('headerPemasukan'), 50000);
    assert.equal(digits('headerPengeluaran'), 18000);
    assert.deepEqual(['totalSaldo', 'availableBalance', 'frozenBalance', 'summaryPemasukan', 'summaryPengeluaran', 'historyTableBody'].map(id => get(id).textContent), snapshot);
    await run('initApp()');
    assert.equal(digits('headerPengeluaran'), 18000);
    month.click();
    assert.equal(digits('headerPengeluaran'), 3000);
    rows.splice(0, 2);
    await run('initApp()');
    assert.equal(digits('headerPemasukan'), 0);
    assert.equal(digits('headerPengeluaran'), 0);
});
