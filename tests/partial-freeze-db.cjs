const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const migration = name => readFileSync(path.join(__dirname, '../migrations', name), 'utf8');

test('partial and full spends are atomic, account scoped and reject stale amounts', async () => {
    const db = new PGlite();
    const user = '00000000-0000-0000-0000-000000000001';
    const other = '00000000-0000-0000-0000-000000000002';
    const id = '00000000-0000-0000-0000-000000000003';
    try {
        await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.test_uid', true), '')::uuid $$;
        GRANT USAGE ON SCHEMA auth TO authenticated;
        CREATE TABLE public.transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, nominal bigint NOT NULL,
            tipe text NOT NULL CHECK (tipe IN ('pemasukan','pengeluaran')), kategori text, deskripsi text NOT NULL,
            created_at timestamptz DEFAULT now());
        ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
        CREATE POLICY own_rows ON public.transactions FOR ALL USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO authenticated;
        INSERT INTO public.transactions (user_id, nominal, tipe, deskripsi) VALUES ('${user}',1000000,'pemasukan','test');`);
        await db.exec(migration('001-freeze-balance.sql'));
        await db.exec(migration('002-partial-frozen-expense.sql'));
        await db.query('INSERT INTO public.transactions (id,user_id,nominal,tipe,deskripsi) VALUES ($1,$2,400000,\'bekukan\',\'test\')', [id,user]);
        const spend = (amount, expected) => db.query('SELECT public.spend_frozen_balance($1,$2,$3) AS id', [id,amount,expected]);
        await db.exec('SET ROLE anon');
        await assert.rejects(spend(1,400000), /permission denied/);
        await db.exec(`SET ROLE authenticated; SET app.test_uid = '${other}'`);
        await assert.rejects(spend(1,400000), /Saldo beku sudah berubah/);
        await db.exec(`SET app.test_uid = '${user}'`);
        await assert.rejects(spend(0,400000), /lebih dari nol/);
        await assert.rejects(spend(400001,400000), /melebihi/);
        await db.exec('RESET ROLE; ALTER TABLE public.transactions ADD CHECK (tipe <> \'pengeluaran\' OR nominal <> 123); SET ROLE authenticated');
        await assert.rejects(spend(123,400000), /check constraint/);
        const amountOf = async rowId => (await db.query('SELECT nominal FROM public.transactions WHERE id=$1',[rowId])).rows[0].nominal;
        assert.equal(Number(await amountOf(id)), 400000);
        const partial = (await spend(150000,400000)).rows[0].id;
        assert.notEqual(partial,id);
        assert.equal(Number(await amountOf(partial)),150000);
        assert.equal(Number(await amountOf(id)),250000);
        await assert.rejects(spend(150000,400000), /Saldo beku sudah berubah/);
        assert.equal((await spend(250000,250000)).rows[0].id,id);
        const { rows } = await db.query(`SELECT tipe, sum(nominal)::int AS amount FROM public.transactions GROUP BY tipe ORDER BY tipe`);
        assert.deepEqual(rows,[{tipe:'pemasukan',amount:1000000},{tipe:'pengeluaran',amount:400000}]);
    } finally { await db.close(); }
});
