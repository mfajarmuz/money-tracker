// Run with NODE_PATH pointing to a directory containing @electric-sql/pglite.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('migration preserves old rows and protects each account on insert, edit and delete', async () => {
    const db = new PGlite();
    try {
        await db.exec(`CREATE TABLE public.transactions (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid,
            nominal bigint NOT NULL, tipe text NOT NULL CHECK (tipe IN ('pemasukan', 'pengeluaran')));`);
        const a = '00000000-0000-0000-0000-000000000001';
        const b = '00000000-0000-0000-0000-000000000002';
        const add = (user, amount, type) => db.query('INSERT INTO public.transactions (user_id, nominal, tipe) VALUES ($1,$2,$3)', [user, amount, type]);
        await add(a, 1000, 'pemasukan');
        await add(b, 1000, 'pemasukan');
        await db.exec(readFileSync(path.resolve(__dirname, '../migrations/001-freeze-balance.sql'), 'utf8'));
        await add(a, 300, 'bekukan');
        await assert.rejects(add(a, 701, 'bekukan'), /Saldo tersedia tidak cukup/);
        await assert.rejects(add(a, 701, 'pengeluaran'), /Saldo tersedia tidak cukup/);
        await assert.rejects(add(a, -5, 'bekukan'), /transactions_positive_freeze_check/);
        await add(b, 800, 'pengeluaran');
        await add(a, 700, 'pengeluaran');
        await assert.rejects(db.query('DELETE FROM public.transactions WHERE id = 1'), /Saldo tersedia tidak cukup/);
        await assert.rejects(db.query('UPDATE public.transactions SET nominal = 999 WHERE id = 1'), /Saldo tersedia tidak cukup/);
        await db.query("DELETE FROM public.transactions WHERE user_id = $1 AND tipe = 'bekukan'", [a]);
        await add(a, 300, 'pengeluaran');
        await add(b, 100, 'bekukan');
        const convert = () => db.query("UPDATE public.transactions SET tipe = 'pengeluaran' WHERE user_id = $1 AND tipe = 'bekukan' RETURNING nominal", [b]);
        assert.equal((await convert()).rows[0].nominal, 100);
        assert.equal((await convert()).rows.length, 0);
        await db.query('DELETE FROM public.transactions WHERE user_id = $1', [b]);
        assert.equal((await db.query('SELECT count(*)::integer AS n FROM public.transactions')).rows[0].n, 3);
    } finally { await db.close(); }
});
