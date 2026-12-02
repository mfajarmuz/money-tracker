BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '25s';

CREATE FUNCTION public.spend_frozen_balance(p_id uuid, p_amount bigint, p_expected_frozen bigint)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
    account_id uuid := auth.uid();
    frozen_row public.transactions%ROWTYPE;
    expense_id uuid;
BEGIN
    IF account_id IS NULL THEN
        RAISE EXCEPTION 'Sesi berakhir. Masuk kembali.' USING ERRCODE = '42501';
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal pengeluaran harus lebih dari nol.' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO frozen_row FROM public.transactions
    WHERE id = p_id AND user_id = account_id AND tipe = 'bekukan' FOR UPDATE;
    IF NOT FOUND OR frozen_row.nominal IS DISTINCT FROM p_expected_frozen THEN
        RAISE EXCEPTION 'Saldo beku sudah berubah. Muat ulang sebelum mencoba lagi.' USING ERRCODE = 'P0001';
    END IF;
    IF p_amount > frozen_row.nominal THEN
        RAISE EXCEPTION 'Nominal melebihi saldo beku.' USING ERRCODE = '22023';
    END IF;
    IF p_amount = frozen_row.nominal THEN
        UPDATE public.transactions SET tipe = 'pengeluaran', kategori = 'Lainnya', created_at = now()
        WHERE id = p_id AND user_id = account_id RETURNING id INTO expense_id;
    ELSE
        UPDATE public.transactions SET nominal = frozen_row.nominal - p_amount
        WHERE id = p_id AND user_id = account_id;
        INSERT INTO public.transactions (deskripsi, nominal, tipe, kategori, created_at, user_id)
        VALUES (frozen_row.deskripsi, p_amount, 'pengeluaran', 'Lainnya', now(), account_id)
        RETURNING id INTO expense_id;
    END IF;
    RETURN expense_id;
END;
$$;

REVOKE ALL ON FUNCTION public.spend_frozen_balance(uuid, bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_frozen_balance(uuid, bigint, bigint) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
