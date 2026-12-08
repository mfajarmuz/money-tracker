// Run with PLAYWRIGHT_MODULE pointing to an installed playwright module.
const assert = require('node:assert/strict');
const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer(async (req, res) => {
    try {
        const p = new URL(req.url, 'http://localhost').pathname;
        const file = path.join(root, p === '/' ? 'index.html' : p);
        res.setHeader('content-type', types[path.extname(file)] || 'text/plain');
        res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
});

function stubSupabase() {
    let user = { id: sessionStorage.getItem('account') || 'alpha', email: 'fixture@example.test' };
    let callback;
    const date = '2026-11-30T10:00:00Z';
    const fixture = JSON.parse(sessionStorage.getItem('fixture') || 'null') || [
        { id: 'same-id', user_id: 'alpha', judul: 'Tagihan listrik', isi: 'Baris satu\n<contoh> &amp;', updated_at: date },
        { id: 'other', user_id: 'alpha', judul: 'Belanja', isi: 'Beras', updated_at: date },
        { id: 'same-id', user_id: 'beta', judul: 'Milik akun kedua', isi: 'Privat', updated_at: date }
    ];
    let count = 0;
    const session = () => user ? { user, access_token: 'fake', refresh_token: 'fake' } : null;
    window.fixtureAuth = (id) => {
        user = id ? { id, email: 'fixture@example.test' } : null;
        if (id) sessionStorage.setItem('account', id);
        callback(id ? 'SIGNED_IN' : 'SIGNED_OUT', session());
    };
    window.supabase = { createClient: () => ({
        auth: { getSession: async () => ({ data: { session: session() } }), getUser: async () => ({ data: { user } }), setSession: async () => ({ error: null }), onAuthStateChange: cb => { callback = cb; } },
        from(table) {
            let filters = {}, action = 'select', payload, returning = false;
            const matches = row => Object.entries(filters).every(([key,value]) => row[key] === value);
            const query = {
                eq(key,value) { filters[key] = value; return this; }, order() { return this; }, range() { return this; },
                select() { returning = true; return this; }, delete() { action = 'delete'; return this; },
                insert(values) { action = 'insert'; payload = values; return this; },
                update(values) { action = 'update'; payload = values; return this; },
                then(resolve) {
                    if (table === 'transactions') {
                        const now = new Date();
                        const start = new Date(now.getFullYear(), now.getMonth(), 1);
                        const old = new Date(+start - 1);
                        const tx = (id, tipe, nominal, date) => ({ id, tipe, nominal, created_at: date.toISOString(), user_id: 'alpha', deskripsi: id });
                        return resolve({ data: [tx('income', 'pemasukan', 1000, start), tx('expense', 'pengeluaran', 200, start), tx('past', 'pengeluaran', 100, old), tx('frozen', 'bekukan', 50, start)].filter(matches), error: null });
                    }
                    if (table !== 'notes') return resolve({ data: [], error: null });
                    if (window.fixtureOffline) return resolve({ error: { message: 'fixture offline' } });
                    let data = fixture.filter(matches);
                    if (action === 'delete') { for (const item of data) fixture.splice(fixture.indexOf(item), 1); }
                    if (action === 'update') for (const item of data) Object.assign(item, payload);
                    if (action === 'insert') { data = payload.map(item => ({ id: `synced-${++count}-${Date.now()}`, ...item })); fixture.push(...data); }
                    sessionStorage.setItem('fixture', JSON.stringify(fixture));
                    return resolve({ data: returning ? data : null, error: null });
                }
            };
            return query;
        }
    }) };
}

(async () => {
    let browser;
    try {
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const base = `http://127.0.0.1:${server.address().port}/`;
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
        const page = await browser.newPage({ viewport: { width: 375, height: 810 } });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.route('**/*', async route => {
            const url = route.request().url();
            if (url.startsWith(base)) return route.continue();
            if (url.includes('@supabase/supabase-js')) return route.fulfill({ contentType: 'application/javascript', body: `(${stubSupabase.toString()})();` });
            if (url.includes('chart.js')) return route.fulfill({ contentType: 'application/javascript', body: 'window.Chart = class { destroy() {} };' });
            return route.abort();
        });
        const pinned = page.locator('#pinnedNotes');
        const notes = page.locator('#notesList');
        const home = () => page.evaluate(() => closeNotesView());
        const open = () => page.locator('#dashboard .quick-action-item').filter({ hasText: 'Catatan' }).click();
        const create = async (title, content) => {
            await page.locator('#notes_view').getByRole('button', { name: 'Catatan Baru' }).click();
            await page.locator('#noteTitle').fill(title);
            await page.locator('#noteContent').fill(content);
            await page.locator('#noteModal button[type=submit]').click();
            await page.locator('#noteModal').waitFor({ state: 'hidden' });
        };
        await page.goto(base);
        await page.locator('#mainContent').waitFor({ state: 'visible' });
        const expense = page.locator('#headerPengeluaran');
        const month = page.getByRole('button', { name: 'Bulan Ini', exact: true }).and(page.locator('#dashboardSummaryMonth'));
        const all = page.getByRole('button', { name: 'Semua Waktu', exact: true });
        await page.waitForFunction(() => document.getElementById('headerPengeluaran').textContent.endsWith('200'));
        assert.equal(await month.getAttribute('aria-pressed'), 'true');
        const saldo = await page.locator('#availableBalance').textContent();
        for (const width of [320, 375, 768, 1440]) {
            await page.setViewportSize({ width, height: 810 });
            assert.equal(await all.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth && el.offsetHeight >= 44), true);
        }
        await all.focus();
        await all.press('Enter');
        assert.match(await expense.textContent(), /300$/);
        assert.equal(await all.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('#availableBalance').textContent(), saldo);
        await page.reload();
        await page.waitForFunction(() => document.getElementById('headerPengeluaran').textContent.endsWith('200'));
        assert.equal(await month.getAttribute('aria-pressed'), 'true');
        await page.setViewportSize({ width: 375, height: 810 });
        assert.equal(await pinned.count(), 1, 'dashboard must contain the pinned section');
        assert.equal(await pinned.isVisible(), false, 'hide empty section');
        await open();
        const pinButton = notes.getByRole('button', { name: 'Pin catatan: Tagihan listrik', exact: true });
        await pinButton.focus();
        await pinButton.press('Enter');
        assert.equal(await notes.getByRole('button', { name: 'Lepas pin: Tagihan listrik' }).evaluate(el => document.activeElement === el), true);
        await notes.getByRole('button', { name: 'Pin catatan: Belanja', exact: true }).click();
        await home();
        await pinned.getByText('Tagihan listrik').waitFor();
        assert.equal(await pinned.getByText('Belanja').count(), 1);
        assert.equal(await pinned.locator('xpath=following-sibling::*[1]').getByText('Riwayat Transaksi').count(), 1);
        assert.equal(await pinned.getByText('Baris satu').textContent(), 'Baris satu\n<contoh> &amp;');
        for (const width of [320, 375, 768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            assert.equal(await pinned.evaluate(el => el.scrollWidth <= el.clientWidth), true, `pin layout overflows at ${width}px`);
        }
        await page.setViewportSize({ width: 375, height: 810 });
        await page.reload();
        await pinned.getByText('Tagihan listrik').waitFor();
        await pinned.getByRole('button', { name: 'Lepas pin: Belanja', exact: true }).click();
        assert.equal(await pinned.getByText('Belanja').count(), 0);
        await page.evaluate(() => window.fixtureAuth('beta'));
        await pinned.waitFor({ state: 'hidden' });
        await open();
        await notes.getByRole('button', { name: 'Pin catatan: Milik akun kedua', exact: true }).waitFor();
        assert.equal(await notes.getByText('Tagihan listrik').count(), 0);
        await home();
        await page.evaluate(() => window.fixtureAuth('alpha'));
        await pinned.getByText('Tagihan listrik').waitFor();
        await pinned.getByRole('button', { name: 'Edit catatan: Tagihan listrik', exact: true }).click();
        await page.locator('#noteTitle').fill('Listrik bulan ini');
        await page.locator('#noteModal button[type=submit]').click();
        await pinned.getByText('Listrik bulan ini').waitFor();
        await open();
        page.once('dialog', dialog => dialog.accept());
        await notes.getByRole('button', { name: 'Hapus catatan: Listrik bulan ini', exact: true }).click();
        await notes.getByText('Belanja').waitFor();
        await home();
        assert.equal(await pinned.isVisible(), false);
        await open();
        await create('Catatan online', 'Satu salinan');
        await notes.getByText('Catatan online').waitFor();
        assert.equal(await notes.getByText('Catatan online').count(), 1);
        await page.evaluate(() => { window.fixtureOffline = true; });
        await create('Catatan offline', 'Tes sinkron');
        await notes.getByRole('button', { name: 'Pin catatan: Catatan offline', exact: true }).click();
        await home();
        await pinned.getByText('Catatan offline').waitFor();
        await page.evaluate(() => { window.fixtureOffline = false; });
        await open();
        await notes.getByRole('button', { name: 'Lepas pin: Catatan offline', exact: true }).waitFor();
        await home();
        await page.reload();
        await pinned.getByText('Catatan offline').waitFor();
        await page.evaluate(() => window.fixtureAuth(null));
        await pinned.waitFor({ state: 'hidden' });
        assert.equal(await pinned.getByText('Catatan offline').count(), 0);
        assert.deepEqual(errors, []);
        console.log('PASS: pinned notes placement, empty state, multi-pin, 4 widths, reload, unpin, account isolation, edit/delete, offline sync, logout; no page errors');
    } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
