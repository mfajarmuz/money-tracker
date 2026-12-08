// ===========================
// Money Tracker — app.js
// Auth + CRUD + Charts
// ===========================

// Supabase Init
const SUPABASE_URL = 'https://rcclzilnplzpixsbtabx.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJjY2x6aWxucGx6cGl4c2J0YWJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0NjIwMzgsImV4cCI6MjA5OTAzODAzOH0.1rxDRNsfGt8juoi0civPOllRLDRWFN74-lTJf5J9BRM';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===========================
// AUTH
// ===========================

// Helper multi-login sessions storage
function getStoredSessions() {
    try {
        return JSON.parse(localStorage.getItem('mt_sessions') || '[]');
    } catch(e) {
        return [];
    }
}

function saveSessions(sessions) {
    localStorage.setItem('mt_sessions', JSON.stringify(sessions));
}

function addSessionToList(session) {
    if (!session || !session.user) return;
    let sessions = getStoredSessions();
    // Remove if exists to update with fresh tokens
    sessions = sessions.filter(s => s.user.id !== session.user.id);
    sessions.push({
        user: session.user,
        access_token: session.access_token,
        refresh_token: session.refresh_token
    });
    saveSessions(sessions);
    localStorage.setItem('mt_current_user_id', session.user.id);
}

// Wrap all DOM-dependent code
document.addEventListener('DOMContentLoaded', () => {

function showAuthScreen() {
    setNotesAccount(null);
    document.getElementById('authScreen').style.display = '';
    document.getElementById('mainContent').style.display = 'none';
    document.getElementById('bottomNav').style.display = 'none';
}

function showApp(user) {
    setNotesAccount(user.id);
    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('mainContent').style.display = '';
    document.getElementById('bottomNav').style.display = '';
    renderAccountsList(user);
    initApp();
}

// Render multi-account list in settings
function renderAccountsList(currentUser) {
    const listEl = document.getElementById('accountsList');
    if (!listEl) return;
    listEl.innerHTML = '';

    const sessions = getStoredSessions();
    if (sessions.length === 0 && currentUser) {
        // Fallback if current user session is active but not stored in multi-login yet
        const { data: { session } } = sb.auth.getSession();
        if (session) {
            addSessionToList(session);
        }
    }

    // Re-get list after fallback update
    const activeSessions = getStoredSessions();

    activeSessions.forEach(s => {
        const isCurrent = s.user.id === currentUser.id;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#f8fafc;border-radius:10px;border:1px solid ' + (isCurrent ? '#3b82f6' : '#e2e8f0') + ';margin-bottom:8px;';

        const info = document.createElement('div');
        info.style.flex = '1';
        if (!isCurrent) {
            info.style.cursor = 'pointer';
            info.addEventListener('click', () => window.switchAccount(s.user.id));
        }
        
        const name = document.createElement('div');
        name.textContent = s.user.email || 'User';
        name.style.cssText = 'font-weight:600;font-size:13px;color:#1e293b;';
        const badge = document.createElement('span');
        badge.textContent = isCurrent ? 'Aktif' : 'Klik untuk beralih';
        badge.style.cssText = 'font-size:10px;color:' + (isCurrent ? '#3b82f6' : '#64748b') + ';font-weight:' + (isCurrent ? 'bold' : 'normal') + ';';
        info.append(name, badge);

        const actions = document.createElement('div');
        const logoutBtn = document.createElement('button');
        logoutBtn.type = 'button';
        logoutBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
        logoutBtn.style.cssText = 'background:none;border:none;color:#ef4444;cursor:pointer;padding:6px;font-size:14px;';
        logoutBtn.title = 'Hapus akun ini';
        logoutBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.removeAccount(s.user.id);
        });
        actions.appendChild(logoutBtn);

        row.append(info, actions);
        listEl.appendChild(row);
    });
}

// Switch Active Account
window.switchAccount = async function(userId) {
    const sessions = getStoredSessions();
    const target = sessions.find(s => s.user.id === userId);
    if (!target) return;

    // Load new session into Supabase client
    const { error } = await sb.auth.setSession({
        access_token: target.access_token,
        refresh_token: target.refresh_token
    });

    if (error) {
        alert('Gagal beralih akun: ' + error.message);
        window.removeAccount(userId);
        return;
    }

    localStorage.setItem('mt_current_user_id', userId);
    location.reload();
};

// Remove / Logout specific account
window.removeAccount = async function(userId) {
    let sessions = getStoredSessions();
    const currentUserId = localStorage.getItem('mt_current_user_id');

    if (userId === currentUserId) {
        await sb.auth.signOut();
        sessions = sessions.filter(s => s.user.id !== userId);
        saveSessions(sessions);
        localStorage.removeItem('mt_current_user_id');
        location.reload();
    } else {
        sessions = sessions.filter(s => s.user.id !== userId);
        saveSessions(sessions);
        location.reload();
    }
};

// Add New Account button trigger
window.addNewAccount = async function() {
    const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin + window.location.pathname,
            queryParams: {
                prompt: 'select_account'
            }
        }
    });
    if (error) alert('Gagal menambah akun: ' + error.message);
};

// Google Login Event Listener
const googleBtn = document.getElementById('googleLoginBtn');
if (googleBtn) {
    googleBtn.addEventListener('click', async () => {
        googleBtn.disabled = true;
        googleBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menghubungkan...';
        
        const { error } = await sb.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + window.location.pathname
            }
        });
        
        if (error) {
            alert('Gagal login dengan Google: ' + error.message);
            googleBtn.disabled = false;
            googleBtn.innerHTML = '<i class="fa-brands fa-google" style="color: #ea4335; font-size: 18px;"></i> Masuk dengan Google';
        }
    });
}

// Check existing session on load
(async function initAuth() {
    // Check if we are returning from a Google OAuth redirect (hash contains tokens)
    const isOAuthCallback = window.location.hash && (window.location.hash.includes('access_token=') || window.location.hash.includes('error='));

    // Check if we need to load a specific user session from multi-login on startup
    const currentUserId = localStorage.getItem('mt_current_user_id');
    const sessions = getStoredSessions();

    if (!isOAuthCallback && currentUserId && sessions.length > 0) {
        const currentSession = sessions.find(s => s.user.id === currentUserId);
        if (currentSession) {
            await sb.auth.setSession({
                access_token: currentSession.access_token,
                refresh_token: currentSession.refresh_token
            });
        }
    }

    const { data: { session } } = await sb.auth.getSession();
    if (session) {
        addSessionToList(session);
        showApp(session.user);
    } else {
        showAuthScreen();
    }

    sb.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
            addSessionToList(session);
            // Only show app if we are not already showing it (avoids double initialization race condition)
            if (document.getElementById('mainContent').style.display === 'none') {
                showApp(session.user);
            } else {
                setNotesAccount(session.user.id);
                if (window.transactionAccount !== session.user.id) {
                    window.clearTransactionAccount?.();
                    setTimeout(() => window.fetchAndRenderGlobal?.(), 0);
                }
            }
        } else if (event === 'SIGNED_OUT') {
            window.clearTransactionAccount?.();
            showAuthScreen();
        }
    });
})();

}); // end DOMContentLoaded

// Logout (global, called from HTML onclick)
window.logoutUser = async function() {
    await sb.auth.signOut();
    document.getElementById('authScreen').style.display = '';
    document.getElementById('mainContent').style.display = 'none';
    document.getElementById('bottomNav').style.display = 'none';
};

// ===========================
// MAIN APP (only runs after auth)
// ===========================
let appInitialized = false;

async function initApp() {
    if (appInitialized) {
        await window.fetchAndRenderGlobal();
        return;
    }
    appInitialized = true;

    window.fetchAndRenderGlobal = fetchAndRender;

    // Navigation (SPA Logic)
    const navLinks = document.querySelectorAll('.nav-link');
    const views = document.querySelectorAll('.view');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('data-target');
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            views.forEach(v => v.classList.remove('active'));
            const targetEl = document.getElementById(targetId);
            if (targetEl) targetEl.classList.add('active');
        });
    });

    // Elements
    const tableBody = document.getElementById('historyTableBody');
    const totalSaldoEl = document.getElementById('totalSaldo');
    const sumPemasukanEl = document.getElementById('summaryPemasukan');
    const sumPengeluaranEl = document.getElementById('summaryPengeluaran');
    const sumTransaksiEl = document.getElementById('summaryTransaksi');
    const chartCanvas = document.getElementById('financeChart');
    const categoryForm = document.getElementById('categoryForm');
    const categoryTableBody = document.getElementById('categoryTableBody');

    // State
    let transactions = [];
    let categories = [];
    let chartInstance = null;
    let currentFilter = 'all';
    window.transactions = [];
    let fetchRevision = 0;
    window.clearTransactionAccount = () => {
        fetchRevision++;
        window.transactionAccount = null;
        transactions = [];
        window.transactions = [];
        updateUI();
        for (const id of ['totalSaldo', 'frozenBalance', 'availableBalance']) document.getElementById(id).textContent = '—';
    };

    const formatter = new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    });

    const dashboardMonth = document.getElementById('dashboardSummaryMonth');
    const dashboardAll = document.getElementById('dashboardSummaryAll');
    let dashboardSummaryPeriod = 'month';

    function renderDashboardSummary(allBalances = calculateBalances(transactions)) {
        const isMonthly = dashboardSummaryPeriod === 'month';
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const { income, expense } = isMonthly ? calculateBalances(transactions.filter(t => {
            if (!t.created_at) return false;
            const date = new Date(t.created_at);
            return date >= monthStart && date < nextMonthStart;
        })) : allBalances;
        dashboardMonth.setAttribute('aria-pressed', String(isMonthly));
        dashboardAll.setAttribute('aria-pressed', String(!isMonthly));
        document.getElementById('headerPemasukan').textContent = formatter.format(income);
        document.getElementById('headerPengeluaran').textContent = formatter.format(expense);
    }

    dashboardMonth.addEventListener('click', () => {
        dashboardSummaryPeriod = 'month';
        renderDashboardSummary();
    });
    dashboardAll.addEventListener('click', () => {
        dashboardSummaryPeriod = 'all';
        renderDashboardSummary();
    });

    // Setup Filter Listeners
    const filterBtns = document.querySelectorAll('.time-filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            updateUI();
        });
    });

    function updateUI() {
        renderFilterCategories();
        renderCategories();

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

        let reportTransactions = transactions;
        if (currentFilter === 'month') {
            reportTransactions = transactions.filter(t => t.created_at >= startOfMonth);
        } else if (currentFilter === 'today') {
            reportTransactions = transactions.filter(t => t.created_at >= startOfDay);
        }

        if (tableBody) tableBody.innerHTML = '';

        const balances = calculateBalances(transactions);


        // Render only the first 6 recent transactions to the dashboard list
        transactions.slice(0, 6).forEach(t => {
            const tTipe = String(t.tipe).toLowerCase();

            if (tableBody) {
                const tr = document.createElement('div');
                tr.setAttribute('data-tipe', t.tipe);
                tr.className = 'tx-row';
                tr.style.cssText = 'display:flex;align-items:center;padding:16px;background:#FFF;border-radius:16px;box-shadow:0 2px 5px rgba(0,0,0,0.05);margin-bottom:12px;position:relative;';

                const iconWrapper = document.createElement('div');
                iconWrapper.className = 'tx-icon';
                const tx = transactionPresentation(tTipe);
                iconWrapper.innerHTML = `<i class="fa-solid ${tx.icon}" style="color:${tx.color}" aria-hidden="true"></i>`;
                iconWrapper.style.cssText = `width:40px;height:40px;border-radius:50%;background:${tx.background};display:flex;align-items:center;justify-content:center;margin-right:12px;`;

                const txDate = new Date(t.created_at);
                const formattedDate = txDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
                const formattedTime = txDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

                const textWrapper = document.createElement('div');
                textWrapper.className = 'tx-copy';
                textWrapper.style.flex = '1';
                const tdDesc = document.createElement('div');
                tdDesc.className = 'tx-description';
                tdDesc.textContent = t.deskripsi;
                tdDesc.style.cssText = 'font-weight:600;font-size:14px;color:#1A1A1A;';
                const tdCat = document.createElement('div');
                tdCat.className = 'tx-meta';
                tdCat.textContent = (tTipe === 'bekukan' ? tx.label : t.kategori || 'Lainnya') + ' \u2022 ' + formattedDate + ' ' + formattedTime;
                tdCat.style.cssText = 'font-size:11px;color:#6B7280;margin-top:2px;';
                textWrapper.append(tdDesc, tdCat);

                const tdNom = document.createElement('div');
                tdNom.className = 'tx-amount';
                tdNom.textContent = tx.sign + formatter.format(t.nominal);
                tdNom.style.cssText = `font-weight:700;font-size:15px;color:${tx.color};margin-right:12px;`;

                // Make row clickable to open details page
                tr.style.cursor = 'pointer';
                tr.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return;
                    openTransactionDetailPage(t);
                });

                tr.append(iconWrapper, textWrapper, tdNom);
                tableBody.appendChild(tr);
            }
        });

        if (totalSaldoEl) totalSaldoEl.textContent = formatter.format(balances.total);
        document.getElementById('frozenBalance').textContent = formatter.format(balances.frozen);
        document.getElementById('availableBalance').textContent = formatter.format(balances.available);
        const frozenList = document.getElementById('frozenBalanceItems');
        frozenList.replaceChildren();
        for (const item of transactions.filter(t => t.tipe === 'bekukan')) {
            const li = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = `${item.deskripsi || 'Saldo beku'} — ${formatter.format(item.nominal)}`;
            button.addEventListener('click', () => window.openTransactionDetailPage(item));
            li.append(button);
            frozenList.append(li);
        }
        if (!frozenList.children.length) {
            const empty = document.createElement('li');
            empty.textContent = 'Tidak ada saldo beku.';
            frozenList.append(empty);
        }

        let reportPemasukan = 0, reportPengeluaran = 0;
        let expenseByCategory = {}, expenseTransactions = [];

        reportTransactions.forEach(t => {
            const nominalAngka = Number(t.nominal) || 0;
            const tTipe = String(t.tipe).toLowerCase();
            const cat = t.kategori || 'Lainnya';
            if (tTipe === 'pemasukan') reportPemasukan += nominalAngka;
            else if (tTipe === 'pengeluaran') {
                reportPengeluaran += nominalAngka;
                expenseByCategory[cat] = (expenseByCategory[cat] || 0) + nominalAngka;
                expenseTransactions.push(t);
            }
        });

        renderDashboardSummary(balances);
        if (sumPemasukanEl) sumPemasukanEl.textContent = formatter.format(reportPemasukan);
        if (sumPengeluaranEl) sumPengeluaranEl.textContent = formatter.format(reportPengeluaran);
        if (sumTransaksiEl) sumTransaksiEl.textContent = formatter.format(reportPemasukan - reportPengeluaran);

        updateChart(expenseByCategory);
        renderTopExpenses(expenseTransactions);

        if (typeof window.filterHistoryList === 'function') window.filterHistoryList();
    }

    function renderTopExpenses(expenseTxs) {
        const topList = document.getElementById('topExpensesList');
        if (!topList) return;
        topList.innerHTML = '';
        const sorted = [...expenseTxs].sort((a, b) => Number(b.nominal) - Number(a.nominal)).slice(0, 3);
        if (sorted.length === 0) {
            topList.innerHTML = '<p style="text-align:center;color:#6B7280;font-size:14px;padding:16px;">Tidak ada pengeluaran di periode ini.</p>';
            return;
        }
        sorted.forEach(t => {
            const tr = document.createElement('div');
            tr.style.cssText = 'display:flex;align-items:center;padding:12px 16px;background:#FFF;border-radius:12px;box-shadow:0 2px 5px rgba(0,0,0,0.03);margin-bottom:8px;';
            const icon = document.createElement('div'); icon.className = 'tx-icon';
            icon.innerHTML = '<i class="fa-solid fa-arrow-up" style="color:#EF4444"></i>';
            icon.style.cssText = 'width:36px;height:36px;border-radius:50%;background:rgba(239,68,68,0.1);display:flex;align-items:center;justify-content:center;margin-right:12px;';
            const text = document.createElement('div');
            text.style.flex = '1';
            const d = document.createElement('div'); d.className = 'tx-description'; d.textContent = t.deskripsi; d.style.cssText = 'font-weight:600;font-size:13px;color:#1A1A1A;';
            const c = document.createElement('div'); c.className = 'tx-meta'; c.textContent = t.kategori || 'Lainnya'; c.style.cssText = 'font-size:11px;color:#6B7280;';
            text.append(d, c);
            const n = document.createElement('div'); n.textContent = formatter.format(t.nominal); n.style.cssText = 'font-weight:700;font-size:14px;color:#EF4444;';
            tr.append(icon, text, n);
            topList.appendChild(tr);
        });
    }

    function updateChart(expenseByCategory) {
        if (!chartCanvas) return;
        if (chartInstance) chartInstance.destroy();
        const labels = Object.keys(expenseByCategory);
        const data = Object.values(expenseByCategory);
        if (labels.length === 0) return;
        const colors = ['#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e','#06b6d4','#3b82f6','#6366f1','#8b5cf6','#d946ef','#f43f5e'];
        chartInstance = new Chart(chartCanvas, {
            type: 'doughnut',
            data: { labels, datasets: [{ data, backgroundColor: colors.slice(0, labels.length), borderWidth: 0, hoverOffset: 4 }] },
            options: {
                responsive: true, maintainAspectRatio: false, cutout: '70%',
                plugins: {
                    legend: { position: 'bottom', labels: { padding: 20, font: { family: "'Inter', sans-serif", size: 12 } } },
                    tooltip: { callbacks: { label: ctx => (ctx.label || '') + ': ' + formatter.format(ctx.parsed) } }
                }
            }
        });
    }

    function renderCategories() {
        const katSelect = document.getElementById('kategori');
        const editPageSelect = document.getElementById('editPageCategorySelect');

        if (katSelect) {
            katSelect.innerHTML = '';
            categories.forEach((cat, i) => {
                const opt = document.createElement('option');
                opt.value = cat.nama;
                opt.textContent = cat.nama;
                if (i === 0) opt.selected = true;
                katSelect.appendChild(opt);
            });
        }

        if (editPageSelect) {
            editPageSelect.innerHTML = '';
            categories.forEach((cat, i) => {
                const opt = document.createElement('option');
                opt.value = cat.nama;
                opt.textContent = cat.nama;
                if (i === 0) opt.selected = true;
                editPageSelect.appendChild(opt);
            });
        }

        if (categoryTableBody) {
            categoryTableBody.innerHTML = '';
            categories.forEach(cat => {
                const tr = document.createElement('div');
                tr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#FFF;border-radius:12px;box-shadow:0 2px 5px rgba(0,0,0,0.03);margin-bottom:8px;';
                
                const name = document.createElement('div'); 
                name.textContent = cat.nama; 
                name.style.cssText = 'font-weight:600;font-size:14px;';
                
                const actionsWrapper = document.createElement('div');
                actionsWrapper.style.cssText = 'display:flex;gap:8px;';

                // Edit Button
                const btnEdit = document.createElement('button');
                btnEdit.type = 'button';
                btnEdit.textContent = 'Edit';
                btnEdit.style.cssText = 'background:rgba(59,130,246,0.1);color:#3b82f6;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;';
                btnEdit.addEventListener('click', () => {
                    window.openEditCategoryModal(cat);
                });

                // Delete Button
                const del = document.createElement('button'); 
                del.type = 'button';
                del.textContent = 'Hapus';
                del.style.cssText = 'background:rgba(239,68,68,0.1);color:#EF4444;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;';
                del.addEventListener('click', async () => {
                    if (transactions.some(t => t.kategori === cat.nama)) { alert('Kategori "' + cat.nama + '" sedang dipakai.'); return; }
                    const { error } = await sb.from('categories').delete().eq('id', cat.id);
                    if (error) { alert('Gagal: ' + error.message); return; }
                    await fetchAndRender();
                });

                actionsWrapper.append(btnEdit, del);
                tr.append(name, actionsWrapper);
                categoryTableBody.appendChild(tr);
            });
        }
    }

    function renderFilterCategories() {
        const filterKategori = document.getElementById('filterKategori');
        if (!filterKategori) return;
        const currentVal = filterKategori.value;
        filterKategori.innerHTML = '<option value="all">Semua Kategori</option>';
        categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat.nama; opt.textContent = cat.nama;
            filterKategori.appendChild(opt);
        });
        if (currentVal && categories.some(c => c.nama === currentVal)) filterKategori.value = currentVal;
        else filterKategori.value = 'all';
    }

    async function fetchAccountTransactions(userId) {
        const rows = [];
        // Request one extra page for an exact multiple of the API page size.
        for (let offset = 0; ; offset += 500) {
            const { data, error } = await sb.from('transactions').select('*').eq('user_id', userId)
                .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 499);
            if (error) return { data: null, error };
            rows.push(...data);
            if (data.length < 500) return { data: rows, error: null };
        }
    }

    async function fetchAndRender() {
        const revision = ++fetchRevision;
        const tbody = document.getElementById('historyTableBody');
        if (tbody) tbody.innerHTML = '<div class="loading-state"><i class="fa-solid fa-circle-notch fa-spin"></i> Memuat data...</div>';

        try {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) return;
            const [{ data: txData, error: txError }, { data: catData, error: catError }] = await Promise.all([
                fetchAccountTransactions(user.id),
                sb.from('categories').select('*').order('created_at', { ascending: true })
            ]);

            if (revision !== fetchRevision) return;
            if (txError) {
                console.error('Tx error:', txError);
                window.clearTransactionAccount();
                if (tbody) tbody.innerHTML = '<div style="text-align:center;padding:20px;color:#ef4444;font-size:13px;">Gagal memuat transaksi. Tarik untuk coba lagi.</div>';
                return;
            } else { 
                transactions = txData || []; 
                window.transactions = transactions;
                window.transactionAccount = user.id;
            }
            
            if (catError) {
                console.error('Cat error:', catError);
            } else {
                categories = catData || [];
            }

            updateUI();
        } catch (err) {
            if (revision !== fetchRevision) return;
            window.clearTransactionAccount();
            console.error('Unexpected fetch error:', err);
            if (tbody) tbody.innerHTML = '<div style="text-align:center;padding:20px;color:#ef4444;font-size:13px;">Koneksi terputus. Silakan refresh halaman.</div>';
        }
    }

    // Category form
    if (categoryForm) {
        categoryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const katInput = document.getElementById('namaKategori');
            const newCat = katInput.value.trim();
            if (!newCat) return;
            if (categories.some(c => c.nama.toLowerCase() === newCat.toLowerCase())) { alert('Kategori sudah ada!'); return; }

            const { data: { user } } = await sb.auth.getUser();
            const { error } = await sb.from('categories').insert([{ nama: newCat, user_id: user.id }]);
            if (error) { alert('Gagal: ' + error.message); return; }
            categoryForm.reset();
            katInput.focus();
            await fetchAndRender();
        });
    }

    // Save transaction
    const saveBtn = document.getElementById('saveTransactionBtn');
    const deleteBtn = document.getElementById('deleteTransactionBtn');
    
    // Resolve an existing ledger entry through the confirmation dialog.
    let pendingResolution = null;
    const expenseFields = document.getElementById('frozenExpenseFields');
    const expenseAmount = document.getElementById('frozenExpenseAmount');
    const expenseRemaining = document.getElementById('frozenExpenseRemaining');
    expenseAmount.addEventListener('input', showExpenseRemaining);

    function showExpenseRemaining() {
        const input = expenseAmount.value.trim();
        const amount = /^\d+$/.test(input) ? Number(input) : NaN;
        const max = pendingResolution?.nominal;
        const valid = Number.isSafeInteger(amount) && amount > 0 && amount <= max;
        expenseAmount.setAttribute('aria-invalid', String(!valid));
        expenseRemaining.textContent = valid
            ? `Sisa saldo beku: ${formatter.format(max - amount)}`
            : `Masukkan nominal utuh dari Rp 1 sampai ${formatter.format(max)}.`;
        return valid ? amount : null;
    }

    // Handle Confirm Delete button click (bind once, permanent listener)
    const btnConfirmDeleteAction = document.getElementById('btnConfirmDeleteAction');
    if (btnConfirmDeleteAction) {
        btnConfirmDeleteAction.addEventListener('click', async () => {
            if (!pendingResolution || pendingResolution.owner !== window.transactionAccount || btnConfirmDeleteAction.disabled) return;
            const { id, type, owner, convert, nominal } = pendingResolution;
            const amount = convert ? showExpenseRemaining() : null;
            if (convert && amount === null) { expenseAmount.focus(); return; }
            
            const buttonLabel = btnConfirmDeleteAction.textContent;
            btnConfirmDeleteAction.textContent = 'Memproses...';
            btnConfirmDeleteAction.disabled = true;

            try {
                const { data, error } = convert
                    ? await sb.rpc('spend_frozen_balance', { p_id: id, p_amount: amount, p_expected_frozen: nominal })
                    : await sb.from('transactions').delete().eq('id', id).eq('user_id', owner).eq('tipe', type).select('id');
                if (error) throw error;
                await fetchAndRender();
                closeDeleteConfirmModal();
                closeDetailPage();
                pendingResolution = null;
                if (convert ? !data : !data?.length) alert('Transaksi sudah berubah atau tidak ditemukan. Saldo sudah dimuat ulang.');
            } catch (error) {
                alert('Gagal memproses transaksi: ' + error.message);
            } finally {
                btnConfirmDeleteAction.textContent = buttonLabel;
                btnConfirmDeleteAction.disabled = false;
            }
        });
    }

    // Global function to open details page
    window.openTransactionDetailPage = function(t) {
        // Record current active view before transitioning so we can navigate back correctly
        const currentActiveView = document.querySelector('.view.active');
        if (currentActiveView && currentActiveView.id !== 'detail_transaksi') {
            window.previousActiveViewId = currentActiveView.id;
        }

        // Hide other views, show detail view
        document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
        document.getElementById('detail_transaksi').classList.add('active');

        // Format Date
        const txDate = new Date(t.created_at);
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const formattedDate = `${days[txDate.getDay()]}, ${txDate.getDate()} ${months[txDate.getMonth()]} ${txDate.getFullYear()}`;
        const formattedTime = txDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        // Update Text Content
        const amountEl = document.getElementById('detailAmount');
        const badgeEl = document.getElementById('detailTypeBadge');
        const headerSec = document.getElementById('detailHeaderSection');
        
        const isFreeze = t.tipe === 'bekukan';
        const tx = transactionPresentation(t.tipe);
        amountEl.textContent = tx.sign + formatter.format(t.nominal);
        badgeEl.textContent = tx.label;
        headerSec.style.background = tx.color;
        badgeEl.style.background = 'rgba(255, 255, 255, 0.2)';

        document.getElementById('detailCategory').textContent = t.kategori || 'Lainnya';
        document.getElementById('detailDate').textContent = formattedDate;
        document.getElementById('detailTime').textContent = formattedTime;
        document.getElementById('detailDescription').textContent = t.deskripsi || 'Tanpa Keterangan';
        
        // Metadata
        const shortId = t.id ? '#' + t.id.substring(0, 8).toUpperCase() : '#-';
        document.getElementById('metaTxId').textContent = shortId;
        document.getElementById('metaCreatedAt').textContent = `${formattedDate}, ${formattedTime}`;

        // Rebind Action Buttons inside Detail Page
        const editBtn = document.getElementById('detailEditBtn');
        const delBtn = document.getElementById('detailDeleteBtn');

        // Clear existing listeners by replacing buttons (only for edit button, delete is simple click now)
        const newEditBtn = editBtn.cloneNode(true);
        editBtn.replaceWith(newEditBtn);

        newEditBtn.textContent = 'Edit';
        newEditBtn.addEventListener('click', () => window.openEditTransactionPage(t));
        const spendBtn = document.getElementById('detailSpendBtn');
        spendBtn.hidden = !isFreeze;
        spendBtn.style.display = isFreeze ? 'block' : 'none';
        spendBtn.onclick = isFreeze ? () => confirmResolution(t, true) : null;

        // Simpler delete click listener: just set global state and show modal
        const newDelBtn = delBtn.cloneNode(true);
        newDelBtn.textContent = isFreeze ? 'Kembalikan Saldo' : 'Hapus';
        delBtn.replaceWith(newDelBtn);
        newDelBtn.addEventListener('click', () => confirmResolution(t, false));
    };

    function confirmResolution(t, convert) {
        const owner = window.transactionAccount;
        if (!owner || !transactions.some(row => row.id === t.id && row.tipe === t.tipe)) return;
        pendingResolution = { id: t.id, type: t.tipe, owner, convert, nominal: Number(t.nominal) };
        expenseFields.hidden = !convert;
        if (convert) { expenseAmount.value = String(t.nominal); showExpenseRemaining(); }
        const isFreeze = t.tipe === 'bekukan';
        const label = convert ? 'Jadikan Pengeluaran' : isFreeze ? 'Kembalikan Saldo' : 'Hapus';
        document.getElementById('deleteConfirmDesc').textContent = convert
            ? `Saldo beku ${formatter.format(t.nominal)}. Pilih nominal pengeluaran hari ini. Saldo tersedia tidak dipotong lagi.`
            : isFreeze ? `Kembalikan ${formatter.format(t.nominal)} ke Saldo Tersedia?`
            : `Hapus transaksi "${t.deskripsi || 'Transaksi'}"? Tindakan ini tidak dapat dibatalkan.`;
        document.getElementById('resolutionTitle').textContent = `${label}?`;
        btnConfirmDeleteAction.textContent = label;
        document.getElementById('deleteConfirmModal').classList.add('active');
    }

    // Global function to open NEW Edit Page view (matching screenshot)
    let editSnapshot = null;
    window.openEditTransactionPage = function(t) {
        if (!window.transactionAccount || !transactions.some(row => row.id === t.id && row.tipe === t.tipe)) return;
        editSnapshot = { owner: window.transactionAccount, id: t.id, nominal: t.nominal, type: t.tipe };
        const frozen = t.tipe === 'bekukan';
        document.getElementById('editFrozenLabel').hidden = !frozen;
        document.getElementById('editTypeOptions').style.display = frozen ? 'none' : 'flex';
        document.getElementById('editDateTimeGroup').style.display = frozen ? 'none' : 'flex';
        document.getElementById('editCategoryGroup').style.display = frozen ? 'none' : '';
        document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
        document.getElementById('edit_transaction_view').classList.add('active');

        // Setup form values
        document.getElementById('editPageTxId').value = t.id;
        document.getElementById('editPageAmount').value = Number(t.nominal || 0).toLocaleString('id-ID');
        document.getElementById('editPageDescription').value = t.deskripsi === 'Tanpa Keterangan' ? '' : (t.deskripsi || '');
        
        const txDate = new Date(t.created_at);
        const yyyy = txDate.getFullYear();
        const mm = String(txDate.getMonth() + 1).padStart(2, '0');
        const dd = String(txDate.getDate()).padStart(2, '0');
        const hh = String(txDate.getHours()).padStart(2, '0');
        const min = String(txDate.getMinutes()).padStart(2, '0');
        
        document.getElementById('editPageDate').value = `${yyyy}-${mm}-${dd}`;
        document.getElementById('editPageTime').value = `${hh}:${min}`;

        // Set type
        window.setEditPageType(t.tipe || 'pengeluaran');

        // Set selected dropdown category value
        const editPageSelect = document.getElementById('editPageCategorySelect');
        if (editPageSelect) {
            editPageSelect.value = t.kategori || 'Lainnya';
        }
    };

    // Helper for segmented control type switcher
    window.setEditPageType = function(type) {
        document.getElementById('editPageTxType').value = type;
        const btnPengeluaran = document.getElementById('btnEditTypePengeluaran');
        const btnPemasukan = document.getElementById('btnEditTypePemasukan');

        if (type === 'pengeluaran') {
            btnPengeluaran.style.cssText = 'flex:1;padding:12px;border:none;border-radius:20px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:#ef4444;color:white;';
            btnPemasukan.style.cssText = 'flex:1;padding:12px;border:none;border-radius:20px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:transparent;color:#64748b;';
        } else {
            btnPengeluaran.style.cssText = 'flex:1;padding:12px;border:none;border-radius:20px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:transparent;color:#64748b;';
            btnPemasukan.style.cssText = 'flex:1;padding:12px;border:none;border-radius:20px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:#3b82f6;color:white;';
        }
    };

    // Submit Action for the Edit Page View
    window.submitEditForm = async function() {
        const id = document.getElementById('editPageTxId').value;
        const snapshot = editSnapshot;
        const owner = window.transactionAccount;
        const submitBtn = document.getElementById('editPageSubmitBtn');
        if (!owner || snapshot?.owner !== owner || snapshot.id !== id || submitBtn.disabled) return;
        const frozen = snapshot.type === 'bekukan';
        const nominal = Number(document.getElementById('editPageAmount').value.replace(/\D/g, ''));
        const tipe = frozen ? 'bekukan' : document.getElementById('editPageTxType').value;
        if (!frozen && !['pemasukan', 'pengeluaran'].includes(tipe)) return;
        const deskripsi = document.getElementById('editPageDescription').value.trim() || 'Tanpa Keterangan';

        if (!Number.isSafeInteger(nominal) || nominal <= 0) {
            alert('Nominal tidak valid!');
            return;
        }
        if (usesFrozenFunds([...transactions.filter(t => t.id !== id), { tipe, nominal }])) {
            alert('Saldo tersedia tidak cukup. Lepas saldo beku terlebih dahulu bila perlu.');
            return;
        }
        const changes = { deskripsi, nominal };
        if (!frozen) {
            const dateVal = document.getElementById('editPageDate').value;
            const timeVal = document.getElementById('editPageTime').value;
            const date = new Date(`${dateVal}T${timeVal}:00`);
            if (!Number.isFinite(date.getTime())) { alert('Tanggal atau waktu tidak valid.'); return; }
            Object.assign(changes, { tipe, kategori: document.getElementById('editPageCategorySelect').value, created_at: date.toISOString() });
        }

        submitBtn.textContent = 'Menyimpan...';
        submitBtn.disabled = true;
        try {
            const { data, error } = await sb.from('transactions').update(changes)
                .eq('id', id).eq('user_id', owner).eq('tipe', snapshot.type).eq('nominal', snapshot.nominal).select('id');
            if (error) throw error;
            await fetchAndRender();
            if (window.transactionAccount !== owner || editSnapshot !== snapshot) return;
            const updatedTx = transactions.find(t => t.id === id);
            if (updatedTx) window.openTransactionDetailPage(updatedTx);
            else closeDetailPage();
            if (!data?.length) alert('Transaksi sudah berubah atau tidak ditemukan. Saldo sudah dimuat ulang.');
        } catch (error) {
            alert('Gagal menyimpan: ' + error.message);
        } finally {
            submitBtn.textContent = 'Simpan Perubahan';
            submitBtn.disabled = false;
        }
    };

    // Global function to open modal in EDIT mode
    window.openEditTransactionModal = function(t) {
        if (t.tipe === 'bekukan') return;
        const modal = document.getElementById('transactionModal');
        modal.classList.add('active');
        
        // Set state
        document.getElementById('editingId').value = t.id;
        
        // Show delete button
        deleteBtn.style.display = 'block';
        
        // Set type
        const type = t.tipe || 'pengeluaran';
        const radios = document.querySelectorAll('input[name="tipe_numpad"][type="radio"]');
        radios.forEach(r => {
            r.checked = (r.value === type);
        });
        if (typeof window.updateFormTypeNumpad === 'function') {
            window.updateFormTypeNumpad(type);
        }
        
        // Set nominal
        window.numpadValue = String(t.nominal || 0);
        if (typeof window.updateAmountDisplay === 'function') {
            window.updateAmountDisplay();
        }
        
        // Set description
        document.getElementById('deskripsi').value = t.deskripsi === 'Tanpa Keterangan' ? '' : t.deskripsi;
        
        // Set active category chip
        const cat = t.kategori || 'Lainnya';
        document.querySelectorAll('.chip-btn').forEach(btn => {
            if (btn.textContent === cat) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        const katSelect = document.getElementById('kategori');
        if (katSelect) katSelect.value = cat;

        // Change save button text
        saveBtn.textContent = 'Simpan Perubahan';
    };

    if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
            const id = document.getElementById('editingId').value;
            const desc = document.getElementById('deskripsi').value || 'Transaksi';
            if (!id || !window.transactionAccount) return;
            if (!confirm(`Hapus transaksi "${desc}"?`)) return;

            deleteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            deleteBtn.disabled = true;

            const { error } = await sb.from('transactions').delete().eq('id', id).eq('user_id', window.transactionAccount);
            
            deleteBtn.innerHTML = 'Hapus';
            deleteBtn.disabled = false;

            if (error) {
                alert('Gagal: ' + error.message);
                return;
            }

            await fetchAndRender();
            if (typeof closeTransactionModal === 'function') closeTransactionModal();
        });
    }

    if (saveBtn) {
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const descInput = document.getElementById('deskripsi');
            const nomInput = document.getElementById('nominal');
            const tipeInput = document.getElementById('tipe');
            const editingIdInput = document.getElementById('editingId');
            const activeChip = document.querySelector('.chip-btn.active');
            let kat = 'Lainnya';
            if (activeChip) kat = activeChip.textContent;
            else { const hk = document.getElementById('kategori'); if (hk && hk.value) kat = hk.value; }

            const desc = descInput.value.trim() || 'Tanpa Keterangan';
            const nom = Number(nomInput.value.replace(/\D/g, ''));
            const tipe = tipeInput ? tipeInput.value : 'pengeluaran';
            const editingId = editingIdInput ? editingIdInput.value : '';
            
            if (!Number.isSafeInteger(nom) || nom <= 0) { alert('Nominal tidak valid!'); return; }
            if (!window.transactionAccount) { alert('Saldo belum dimuat. Coba lagi setelah data tampil.'); return; }
            if (tipe === 'bekukan' && editingId) { alert('Tambahkan pembekuan sebagai transaksi baru.'); return; }
            if (usesFrozenFunds([...transactions.filter(t => t.id !== editingId), { tipe, nominal: nom }])) {
                alert('Saldo tersedia tidak cukup. Lepas saldo beku terlebih dahulu bila perlu.');
                return;
            }

            saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
            saveBtn.disabled = true;

            let result;
            if (editingId) {
                // UPDATE Mode
                result = await sb.from('transactions').update({
                    deskripsi: desc, nominal: nom, tipe: tipe, kategori: kat
                }).eq('id', editingId).eq('user_id', window.transactionAccount);
            } else {
                // INSERT Mode
                const { data: { user } } = await sb.auth.getUser();
                result = user && user.id === window.transactionAccount
                    ? await sb.from('transactions').insert([{
                        deskripsi: desc, nominal: nom, tipe, kategori: tipe === 'bekukan' ? null : kat, user_id: user.id
                    }])
                    : { error: { message: 'Akun berubah atau sesi berakhir. Muat ulang halaman.' } };
            }

            saveBtn.innerHTML = editingId ? 'Simpan Perubahan' : 'Simpan Transaksi';
            saveBtn.disabled = false;
            if (result.error) { alert('Gagal: ' + result.error.message); return; }

            await fetchAndRender();
            descInput.value = '';
            nomInput.value = '0';
            if (editingIdInput) editingIdInput.value = '';
            if (typeof window.numpadValue !== 'undefined') window.numpadValue = '0';
            if (typeof window.updateAmountDisplay === 'function') window.updateAmountDisplay();
            if (typeof closeTransactionModal === 'function') closeTransactionModal();
        });
    }

    // Initial load
    await fetchAndRender();
}

// === GLOBAL ADVANCED HISTORY FILTER LOGIC ===
window.filterHistoryList = () => {
    const queryEl = document.getElementById('searchKeterangan');
    const kategoriEl = document.getElementById('filterKategori');
    const tahunEl = document.getElementById('filterTahun');
    const bulanEl = document.getElementById('filterBulan');
    const tanggalEl = document.getElementById('filterTanggal');
    
    if (!queryEl || !kategoriEl || !tahunEl || !bulanEl || !tanggalEl) return;

    const query = queryEl.value.toLowerCase().trim();
    const kategori = kategoriEl.value;
    const tahun = tahunEl.value;
    const bulan = bulanEl.value;
    const tanggal = tanggalEl.value; // YYYY-MM-DD format
    
    const listBody = document.getElementById('filterHistoryTableBody');
    if (!listBody) return;
    listBody.innerHTML = '';

    const dataList = window.transactions || [];

    const filtered = dataList.filter(t => {
        const matchQuery = t.deskripsi.toLowerCase().includes(query);
        const matchCat = (kategori === 'all') || (t.kategori === kategori);
        
        const txDate = new Date(t.created_at);
        
        // Filter Tahun
        const matchTahun = (tahun === 'all') || (txDate.getFullYear().toString() === tahun);
        
        // Filter Bulan
        const matchBulan = (bulan === 'all') || (txDate.getMonth().toString() === bulan);
        
        // Filter Hari / Tanggal Spesifik
        let matchTanggal = true;
        if (tanggal) {
            const yyyy = txDate.getFullYear();
            const mm = String(txDate.getMonth() + 1).padStart(2, '0');
            const dd = String(txDate.getDate()).padStart(2, '0');
            const formattedTxDate = `${yyyy}-${mm}-${dd}`;
            matchTanggal = formattedTxDate === tanggal;
        }

        return matchQuery && matchCat && matchTahun && matchBulan && matchTanggal;
    });

    if (filtered.length === 0) {
        listBody.innerHTML = '<div style="text-align:center;padding:32px;color:#6b7280;font-size:14px;">Tidak ada transaksi yang cocok.</div>';
        return;
    }

    const fmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 });

    filtered.forEach(t => {
        const tr = document.createElement('div');
        tr.className = 'tx-row';
        const tipeIcon = String(t.tipe).toLowerCase();
        tr.style.cssText = 'display:flex;align-items:center;padding:16px;background:#FFF;border-radius:16px;box-shadow:0 2px 5px rgba(0,0,0,0.05);margin-bottom:12px;';

        const icon = document.createElement('div'); icon.className = 'tx-icon';
        const tx = transactionPresentation(tipeIcon);
        icon.innerHTML = `<i class="fa-solid ${tx.icon}" style="color:${tx.color}" aria-hidden="true"></i>`;
        icon.style.cssText = `width:40px;height:40px;border-radius:50%;background:${tx.background};display:flex;align-items:center;justify-content:center;margin-right:12px;`;

        const details = document.createElement('div'); details.className = 'tx-copy'; details.style.flex = '1';
        const d = document.createElement('div'); d.className = 'tx-description'; d.textContent = t.deskripsi; d.style.cssText = 'font-weight:600;font-size:14px;color:#1A1A1A;';
        const txDate = new Date(t.created_at);
        const c = document.createElement('div'); c.className = 'tx-meta';
        c.textContent = (tipeIcon === 'bekukan' ? tx.label : t.kategori || 'Lainnya') + ' \u2022 ' + txDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + txDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        c.style.cssText = 'font-size:11px;color:#6B7280;margin-top:2px;';
        details.append(d, c);

        const nom = document.createElement('div'); nom.className = 'tx-amount';
        nom.textContent = tx.sign + fmt.format(t.nominal);
        nom.style.cssText = `font-weight:700;font-size:15px;color:${tx.color};margin-right:12px;`;

        // Make row clickable to open details page
        tr.style.cursor = 'pointer';
        tr.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            openTransactionDetailPage(t);
        });

        tr.append(icon, details, nom);
        listBody.appendChild(tr);
    });
};

// === GLOBAL EXPORT & RESET ===
window.exportToPDF = async () => {
    const startInput = document.getElementById('pdfStartDate').value;
    const endInput = document.getElementById('pdfEndDate').value;

    if (!startInput || !endInput) {
        alert("Pilih rentang tanggal mulai dan selesai terlebih dahulu!");
        return;
    }

    const startDate = new Date(startInput + 'T00:00:00');
    const endDate = new Date(endInput + 'T23:59:59');

    if (endDate < startDate) {
        alert("Tanggal selesai tidak boleh mendahului tanggal mulai!");
        return;
    }

    const allData = (window.transactions || []).filter(t => t.tipe !== 'bekukan');
    
    // 1. Calculate Saldo Awal (cumulative balance of all transactions BEFORE startDate)
    let saldoAwal = 0;
    allData.forEach(t => {
        const txTime = new Date(t.created_at);
        if (txTime < startDate) {
            const nominal = Number(t.nominal) || 0;
            const isIncome = String(t.tipe).toLowerCase() === 'pemasukan';
            if (isIncome) saldoAwal += nominal;
            else saldoAwal -= nominal;
        }
    });

    // 2. Filter transactions in the selected date range
    const filtered = allData.filter(t => {
        const txTime = new Date(t.created_at);
        return txTime >= startDate && txTime <= endDate;
    }).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    // Initialize jsPDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // Fetch user details for statement header
    const { data: { user } } = await sb.auth.getUser();
    const userEmail = user ? user.email : 'User';

    // Format Dates for header
    const formatStatementDate = (dStr) => {
        const d = new Date(dStr);
        return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    // 1. PDF Title & Bank Header Style
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text("REKENING KORAN", 10, 20); // changed 14 -> 10
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text("Laporan Mutasi Keuangan Pribadi", 10, 25); // changed 14 -> 10

    // Divider Line
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.5);
    doc.line(10, 29, 200, 29); // changed 14 -> 10, 196 -> 200

    // 2. Metadata Info Grid
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("Pemilik Rekening:", 10, 36); // changed 14 -> 10
    doc.setFont("helvetica", "normal");
    doc.text(userEmail, 42, 36); // changed 45 -> 42

    doc.setFont("helvetica", "bold");
    doc.text("Periode Laporan:", 10, 42); // changed 14 -> 10
    doc.setFont("helvetica", "normal");
    doc.text(`${formatStatementDate(startDate)} - ${formatStatementDate(endDate)}`, 42, 42); // changed 45 -> 42

    doc.setFont("helvetica", "bold");
    doc.text("Tanggal Cetak:", 10, 48); // changed 14 -> 10
    doc.setFont("helvetica", "normal");
    doc.text(new Date().toLocaleString('id-ID'), 42, 48); // changed 45 -> 42

    // 3. Process Transaction Rows & Calculate Balances starting from Saldo Awal
    let runningBalance = saldoAwal;
    let totalDebit = 0; // Income
    let totalKredit = 0; // Expense

    // Helper to format currency values cleanly in table
    const formatRowCurrency = (val) => {
        if (val === 0) return "Rp 0";
        return val >= 0 
            ? "Rp " + val.toLocaleString('id-ID') 
            : "-Rp " + Math.abs(val).toLocaleString('id-ID');
    };

    // Row 0 is the starting balance row
    const tableRows = [
        [
            "-",
            "-",
            "SALDO AWAL PERIODE",
            "-",
            "-",
            "-",
            formatRowCurrency(saldoAwal)
        ]
    ];

    filtered.forEach((t, index) => {
        const nominal = Number(t.nominal) || 0;
        const isIncome = String(t.tipe).toLowerCase() === 'pemasukan';
        
        let debitStr = "-";
        let kreditStr = "-";

        if (isIncome) {
            runningBalance += nominal;
            totalDebit += nominal;
            debitStr = "Rp " + nominal.toLocaleString('id-ID');
        } else {
            runningBalance -= nominal;
            totalKredit += nominal;
            kreditStr = "Rp " + nominal.toLocaleString('id-ID');
        }

        const tDate = new Date(t.created_at);
        const formattedTxDate = tDate.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' }) + ' ' + tDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');

        tableRows.push([
            index + 1,
            formattedTxDate,
            t.deskripsi || 'Tanpa Keterangan',
            t.kategori || 'Lainnya',
            debitStr,
            kreditStr,
            formatRowCurrency(runningBalance)
        ]);
    });

    // 4. Render Table using AutoTable plugin with clean styles
    doc.autoTable({
        startY: 54,
        head: [['No', 'Tanggal', 'Keterangan', 'Kategori', 'Debit (Masuk)', 'Kredit (Keluar)', 'Saldo']],
        body: tableRows,
        theme: 'striped',
        margin: { left: 10, right: 10 }, // Force margin left & right to 10
        headStyles: {
            fillColor: [30, 41, 59], // Slate-800
            textColor: [255, 255, 255],
            fontSize: 8.5,
            fontStyle: 'bold',
            halign: 'center'
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 12 }, // Increased from 8 to 12 to prevent double-digit wrapping
            1: { halign: 'center', cellWidth: 26 },
            2: { cellWidth: 'auto' }, // Let description wrap and take remaining space
            3: { halign: 'center', cellWidth: 24 }, // Increased from 22 to 24
            4: { halign: 'right', cellWidth: 28 },
            5: { halign: 'right', cellWidth: 28 },
            6: { halign: 'right', cellWidth: 30 }
        },
        styles: {
            fontSize: 8,
            cellPadding: 3,
            valign: 'middle',
            overflow: 'linebreak' // Auto wrap text for description column
        },
        didParseCell: function (data) {
            // Style the Saldo Awal row to look slightly distinct (italic/bold)
            if (data.row.index === 0) {
                data.cell.styles.fontStyle = 'bold';
                if (data.column.index === 2) {
                    data.cell.styles.textColor = [100, 116, 139]; // slate-500
                }
            }
        }
    });

    // 5. Append Summary / Total Rekap below table
    const finalY = doc.lastAutoTable.finalY + 12;

    doc.setDrawColor(226, 232, 240); // slate-200
    doc.line(10, finalY - 4, 200, finalY - 4); // changed 14 -> 10, 196 -> 200

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);

    doc.text("RINGKASAN MUTASI", 10, finalY); // changed 14 -> 10
    
    doc.setFontSize(9);
    
    doc.setFont("helvetica", "normal");
    doc.text(`Saldo Awal Periode:`, 10, finalY + 8); // changed 14 -> 10
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text(`Rp ${saldoAwal.toLocaleString('id-ID')}`, 66, finalY + 8); // changed 70 -> 66

    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(`Total Pemasukan (Debit):`, 10, finalY + 14); // changed 14 -> 10
    doc.setFont("helvetica", "bold");
    doc.setTextColor(16, 185, 129); // green
    doc.text(`+ Rp ${totalDebit.toLocaleString('id-ID')}`, 66, finalY + 14); // changed 70 -> 66

    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(`Total Pengeluaran (Kredit):`, 10, finalY + 20); // changed 14 -> 10
    doc.setFont("helvetica", "bold");
    doc.setTextColor(239, 68, 68); // red
    doc.text(`- Rp ${totalKredit.toLocaleString('id-ID')}`, 66, finalY + 20); // changed 70 -> 66

    // Divider for final balance
    doc.setDrawColor(226, 232, 240);
    doc.line(10, finalY + 24, 100, finalY + 24); // changed 14 -> 10

    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text(`Saldo Akhir Periode:`, 10, finalY + 29); // changed 14 -> 10
    const balanceColor = runningBalance >= 0 ? [16, 185, 129] : [239, 68, 68];
    doc.setTextColor(balanceColor[0], balanceColor[1], balanceColor[2]);
    doc.text(`Rp ${runningBalance.toLocaleString('id-ID')}`, 66, finalY + 29); // changed 70 -> 66

    // Save generated PDF
    const filename = `Rekening_Koran_${startInput}_sd_${endInput}.pdf`;
    doc.save(filename);
};

window.exportToCSV = () => {
    if (!window.transactions || window.transactions.length === 0) { alert('Tidak ada data!'); return; }
    let csv = "data:text/csv;charset=utf-8,ID,Tanggal,Deskripsi,Kategori,Nominal,Tipe\n";
    window.transactions.forEach(t => {
        csv += '"' + t.id + '","' + t.created_at + '","' + t.deskripsi + '","' + (t.kategori || '') + '",' + t.nominal + ',"' + t.tipe + '"\n';
    });
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'Money_Tracker_' + new Date().toISOString().slice(0, 10) + '.csv');
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
};

window.dangerResetDatabase = async () => {
    if (!confirm('Hapus SELURUH transaksi? Ini permanen!')) return;
    if (prompt("Ketik 'HAPUS' untuk konfirmasi:") !== 'HAPUS') { alert('Dibatalkan.'); return; }
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { error } = await sb.from('transactions').delete().eq('user_id', user.id);
    if (error) alert('Gagal: ' + error.message);
    else { alert('Database dibersihkan!'); await window.fetchAndRenderGlobal(); }
};

// === GLOBAL EDIT CATEGORY LOGIC ===
window.openEditCategoryModal = function(cat) {
    const modal = document.getElementById('editCategoryModal');
    if (!modal) return;
    
    document.getElementById('editCategoryId').value = cat.id;
    document.getElementById('editCategoryOldName').value = cat.nama;
    document.getElementById('editCategoryNewName').value = cat.nama;
    
    modal.classList.add('active');
};

window.submitEditCategory = async function() {
    const id = document.getElementById('editCategoryId').value;
    const oldName = document.getElementById('editCategoryOldName').value;
    const newName = document.getElementById('editCategoryNewName').value.trim();

    if (!newName) {
        alert("Nama kategori tidak boleh kosong!");
        return;
    }

    if (oldName.toLowerCase() === newName.toLowerCase()) {
        closeEditCategoryModal();
        return;
    }

    const confirmBtn = document.querySelector('#editCategoryModal .btn-primary:not([onclick*="close"])');
    confirmBtn.textContent = 'Menyimpan...';
    confirmBtn.disabled = true;

    // 1. Update category name in categories table
    const { error: catError } = await sb.from('categories').update({ nama: newName }).eq('id', id);

    if (catError) {
        alert("Gagal mengupdate kategori: " + catError.message);
        confirmBtn.textContent = 'Simpan';
        confirmBtn.disabled = false;
        return;
    }

    // 2. Cascade update category name in all transactions that used the old name
    const { error: txError } = await sb.from('transactions').update({ kategori: newName }).eq('kategori', oldName);

    confirmBtn.textContent = 'Simpan';
    confirmBtn.disabled = false;

    if (txError) {
        alert("Kategori terupdate, tetapi gagal mengupdate transaksi lama: " + txError.message);
    }

    await window.fetchAndRenderGlobal();
    closeEditCategoryModal();
};

// ===========================
// NOTES MODULE (Catatan Keuangan per Akun)
// ===========================

window.notesList = [];
let notesAccount = null;
let notesRequest = null;

function setNotesAccount(userId) {
    if (notesAccount === userId) return;
    notesAccount = userId;
    notesRequest = null;
    window.notesList = [];
    closeNoteModal();
    window.renderNotes();
    if (userId) void window.fetchNotes();
}

function readNotesStorage(prefix, userId) {
    try {
        const value = JSON.parse(localStorage.getItem(`${prefix}${userId}`) || '[]');
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

function getLocalNotes(userId) {
    return readNotesStorage('mt_notes_', userId);
}

function saveLocalNotes(userId, notes) {
    localStorage.setItem(`mt_notes_${userId}`, JSON.stringify(notes));
}

function getPinnedIds(userId) {
    return new Set(readNotesStorage('mt_note_pins_', userId));
}

function savePinnedIds(userId, ids) {
    try {
        localStorage.setItem(`mt_note_pins_${userId}`, JSON.stringify([...ids]));
        return true;
    } catch {
        alert('Status pin tidak bisa disimpan di browser ini.');
        return false;
    }
}

function toggleNotePin(id) {
    if (!notesAccount || !window.notesList.some(n => n.id === id)) return;
    const ids = getPinnedIds(notesAccount);
    if (!ids.delete(id)) ids.add(id);
    if (savePinnedIds(notesAccount, ids)) window.renderNotes();
}

function isLocalNote(id) {
    return typeof id === 'string' && id.startsWith('local_');
}

window.fetchNotes = function() {
    const userId = notesAccount;
    if (!userId) return;
    if (notesRequest) return notesRequest;
    const listEl = document.getElementById('notesList');
    if (listEl && !window.notesList.length) {
        listEl.textContent = 'Memuat catatan…';
    }
    const request = Promise.resolve().then(async () => {
        const isCurrent = () => notesRequest === request && notesAccount === userId;
        let loadedNotes = getLocalNotes(userId);
        try {
            const { data, error } = await sb.from('notes').select('*').eq('user_id', userId).order('updated_at', { ascending: false });
            if (!isCurrent()) return;
            if (error) throw error;
            loadedNotes = data || [];
            // Replace a local ID only after Supabase returns the saved row.
            for (const note of getLocalNotes(userId).filter(n => isLocalNote(n.id))) {
                if (!isCurrent()) return;
                try {
                    const { data: rows, error: syncError } = await sb.from('notes').insert([{
                        judul: note.judul, isi: note.isi, user_id: userId,
                        created_at: note.created_at, updated_at: note.updated_at
                    }]).select();
                    if (syncError || !rows?.length) throw syncError || new Error('Missing synced note');
                    // Complete bookkeeping for this specific account even if the active account switched during the request.
                    const ids = getPinnedIds(userId);
                    if (ids.delete(note.id)) {
                        ids.add(rows[0].id);
                        savePinnedIds(userId, ids);
                    }
                    saveLocalNotes(userId, getLocalNotes(userId).filter(n => n.id !== note.id));
                    loadedNotes.unshift(rows[0]);
                } catch (e) {
                    console.warn('Catatan lokal belum tersinkron:', e);
                    loadedNotes.push(note);
                }
            }
        } catch (e) {
            console.warn('Supabase notes fetch fallback to local:', e);
        }
        if (!isCurrent()) return;
        window.notesList = loadedNotes;
        window.renderNotes();
    }).finally(() => {
        if (notesRequest === request) notesRequest = null;
    });
    notesRequest = request;
    return request;
};

function createNoteCard(note, pinned, dashboard) {
    const title = note.judul || 'Tanpa Judul';
    const card = document.createElement('article');
    card.className = 'note-card';
    const header = document.createElement('div');
    header.className = 'note-card-header';
    const heading = document.createElement('h4');
    heading.textContent = title;
    const actions = document.createElement('div');
    actions.className = 'note-card-actions';
    function button(icon, label, action) {
        const el = document.createElement('button');
        el.type = 'button';
        el.title = el.ariaLabel = `${label}: ${title}`;
        el.innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i>`;
        el.addEventListener('click', action);
        actions.append(el);
        return el;
    }
    const pin = button('thumbtack', pinned ? 'Lepas pin' : 'Pin catatan', () => {
        const hadFocus = document.activeElement === pin;
        toggleNotePin(note.id);
        if (hadFocus && !pin.isConnected) {
            if (dashboard) {
                const next = document.querySelector('#pinnedNotesList button');
                (next || document.querySelector('#dashboard .recent-transactions .view-all'))?.focus();
            } else {
                document.getElementById('notesList').querySelectorAll('.note-card')[index]?.querySelector('button')?.focus();
            }
        }
    });
    const index = window.notesList.indexOf(note);
    pin.setAttribute('aria-pressed', String(pinned));
    button('pen', 'Edit catatan', () => openNoteModal(note.id));
    if (!dashboard) button('trash-can', 'Hapus catatan', () => window.handleDeleteNote(note.id)).classList.add('note-delete');
    header.append(heading, actions);
    const content = document.createElement('p');
    content.className = 'note-card-content';
    content.textContent = note.isi || '';
    const date = document.createElement('small');
    date.textContent = new Date(note.updated_at || note.created_at || Date.now()).toLocaleString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    card.append(header, content, date);
    return card;
}

window.renderNotes = function() {
    const notes = window.notesList;
    const pins = getPinnedIds(notesAccount);
    const pinned = notes.filter(n => pins.has(n.id));
    const section = document.getElementById('pinnedNotes');
    document.getElementById('pinnedNotesList').replaceChildren(...pinned.map(n => createNoteCard(n, true, true)));
    section.hidden = pinned.length === 0;

    const listEl = document.getElementById('notesList');
    if (notes.length === 0) {
        listEl.innerHTML = `
            <div style="text-align:center; padding: 40px 20px; background: white; border-radius: var(--radius-md); box-shadow: var(--shadow-sm);">
                <i class="fa-solid fa-note-sticky" style="font-size: 40px; color: #cbd5e1; margin-bottom: 12px;"></i>
                <h4 style="font-size: 15px; color: var(--clr-text-main); font-weight: 600; margin-bottom: 4px;">Belum Ada Catatan</h4>
                <p style="font-size: 12px; color: var(--clr-text-muted); margin-bottom: 16px;">Buat catatan atau pengingat belanja & utang piutangmu di sini.</p>
                <button type="button" onclick="openNoteModal()" class="btn-primary" style="padding: 8px 16px; font-size: 13px; background: #a855f7; border-radius: 8px; color: white; border: none; cursor: pointer;">
                    <i class="fa-solid fa-plus"></i> Buat Catatan Pertama
                </button>
            </div>
        `;
        return;
    }

    listEl.replaceChildren(...notes.map(n => createNoteCard(n, pins.has(n.id), false)));
};

window.handleSaveNote = async function(event) {
    if (event) event.preventDefault();

    const idInput = document.getElementById('noteId');
    const titleInput = document.getElementById('noteTitle');
    const contentInput = document.getElementById('noteContent');

    const id = idInput.value;
    const judul = titleInput.value.trim();
    const isi = contentInput.value.trim();

    if (!judul) return;

    const userId = notesAccount;
    if (!userId) return;
    const now = new Date().toISOString();
    const existing = window.notesList.find(n => n.id === id);
    if (id && !existing) return;
    try {
        if (id && isLocalNote(id)) {
            saveLocalNotes(userId, getLocalNotes(userId).map(n => n.id === id ? { ...n, judul, isi, updated_at: now } : n));
        } else if (id) {
            const { error } = await sb.from('notes').update({ judul, isi, updated_at: now }).eq('id', id).eq('user_id', userId);
            if (error) throw error;
        } else {
            const row = { judul, isi, user_id: userId, created_at: now, updated_at: now };
            try {
                const { error } = await sb.from('notes').insert([row]);
                if (error) throw error;
            } catch {
                const newNote = { ...row, id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) };
                saveLocalNotes(userId, [newNote, ...getLocalNotes(userId)]);
            }
        }
    } catch (e) {
        if (notesAccount === userId) alert('Gagal menyimpan catatan: ' + e.message);
        return;
    }
    if (notesAccount !== userId) return;
    await notesRequest;
    if (notesAccount !== userId) return;
    closeNoteModal();
    await window.fetchNotes();
};

window.handleDeleteNote = async function(id) {
    const userId = notesAccount;
    if (!userId || !window.notesList.some(n => n.id === id) || !confirm('Apakah kamu yakin ingin menghapus catatan ini?')) return;
    try {
        if (isLocalNote(id)) {
            saveLocalNotes(userId, getLocalNotes(userId).filter(n => n.id !== id));
        } else {
            const { error } = await sb.from('notes').delete().eq('id', id).eq('user_id', userId);
            if (error) throw error;
        }
    } catch (e) {
        if (notesAccount === userId) alert('Gagal menghapus catatan: ' + e.message);
        return;
    }
    const ids = getPinnedIds(userId);
    if (ids.delete(id)) savePinnedIds(userId, ids);
    if (notesAccount !== userId) return;
    await notesRequest;
    if (notesAccount === userId) await window.fetchNotes();
};
