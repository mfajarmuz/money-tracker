// Shared ledger rules for dashboard, reports and mutation validation.
function calculateBalances(rows) {
    let income = 0, expense = 0, frozen = 0;
    for (const { tipe, nominal } of rows) {
        const amount = Number(nominal) || 0;
        if (tipe === 'pemasukan') income += amount;
        else if (tipe === 'pengeluaran') expense += amount;
        else if (tipe === 'bekukan') frozen += amount;
    }
    const total = income - expense;
    return { income, expense, total, frozen, available: total - frozen };
}

function usesFrozenFunds(rows) {
    const { frozen, available } = calculateBalances(rows);
    return frozen > 0 && available < 0;
}

function transactionPresentation(type) {
    if (type === 'pemasukan') return { label: 'Penerimaan', sign: '+ ', color: '#047857', background: '#d1fae5', icon: 'fa-arrow-down' };
    if (type === 'bekukan') return { label: 'Bekukan', sign: '', color: '#4338ca', background: '#e0e7ff', icon: 'fa-snowflake' };
    return { label: 'Pengeluaran', sign: '− ', color: '#b91c1c', background: '#fee2e2', icon: 'fa-arrow-up' };
}
