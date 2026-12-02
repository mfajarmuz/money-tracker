-- Apply only after inspecting the live transactions CHECK and account RLS policies.
-- The existing app writes transactions.user_id; this migration requires that column.
BEGIN;

ALTER TABLE public.transactions DROP CONSTRAINT transactions_tipe_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_tipe_check
    CHECK (tipe IN ('pemasukan', 'pengeluaran', 'bekukan'));
ALTER TABLE public.transactions ADD CONSTRAINT transactions_positive_freeze_check
    CHECK (tipe <> 'bekukan' OR (nominal > 0 AND user_id IS NOT NULL));

-- Use statement transition tables so bulk delete and multi-row mutations are
-- validated against the final ledger, not intermediate row states.
-- PostgREST normally uses READ COMMITTED, where a VOLATILE function's query
-- after acquiring the lock sees the preceding writer's committed ledger.
CREATE FUNCTION public.validate_frozen_balances()
RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    affected uuid[];
    account_id uuid;
    frozen numeric;
    total numeric;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT array_agg(DISTINCT user_id ORDER BY user_id) INTO affected FROM new_rows WHERE user_id IS NOT NULL;
    ELSIF TG_OP = 'DELETE' THEN
        SELECT array_agg(DISTINCT user_id ORDER BY user_id) INTO affected FROM old_rows WHERE user_id IS NOT NULL;
    ELSE
        SELECT array_agg(user_id ORDER BY user_id) INTO affected FROM (
            SELECT user_id FROM old_rows WHERE user_id IS NOT NULL
            UNION SELECT user_id FROM new_rows WHERE user_id IS NOT NULL
        ) AS accounts;
    END IF;
    IF affected IS NULL THEN RETURN NULL; END IF;
    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Validasi saldo memerlukan transaksi READ COMMITTED.' USING ERRCODE = '0A000';
    END IF;
    FOREACH account_id IN ARRAY affected LOOP
        PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('money-tracker-freeze:' || account_id::text, 0));
        SELECT coalesce(sum(nominal) FILTER (WHERE tipe = 'bekukan'), 0),
               coalesce(sum(CASE tipe WHEN 'pemasukan' THEN nominal WHEN 'pengeluaran' THEN -nominal::numeric ELSE 0 END), 0)
          INTO frozen, total
          FROM public.transactions WHERE user_id = account_id;
        IF frozen > 0 AND frozen > total THEN
            RAISE EXCEPTION 'Saldo tersedia tidak cukup. Lepas saldo beku terlebih dahulu bila perlu.' USING ERRCODE = '23514';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_frozen_balances() FROM PUBLIC;

CREATE TRIGGER validate_frozen_balance_insert AFTER INSERT ON public.transactions
    REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.validate_frozen_balances();
CREATE TRIGGER validate_frozen_balance_update AFTER UPDATE ON public.transactions
    REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.validate_frozen_balances();
CREATE TRIGGER validate_frozen_balance_delete AFTER DELETE ON public.transactions
    REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.validate_frozen_balances();

COMMIT;
