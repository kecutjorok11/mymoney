
import { createClient } from
"https://esm.sh/@supabase/supabase-js@2";

// =====================================
// 1. SUPABASE
// =====================================

const SUPABASE_URL =
    "https://jzqhxjlsqatjcheiwrwk.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_JBQXayRtGrw_dWELEcPaqg_Fkl0ZcuO";

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// =====================================
// 2. ELEMENT
// =====================================

const $ = id => document.getElementById(id);

let currentUser = null;
let transactions = [];

function formatRupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(value);
}

function today() {
    const date = new Date();
    date.setMinutes(
        date.getMinutes() - date.getTimezoneOffset()
    );

    return date.toISOString().split("T")[0];
}

function message(id, text, error = false) {
    const element = $(id);

    element.textContent = text;
    element.classList.toggle("error", error);
}

// =====================================
// 3. LOGIN / DASHBOARD
// =====================================

function showDashboard(user) {
    currentUser = user;

    $("authSection").classList.add("hidden");
    $("appSection").classList.remove("hidden");
    $("logoutBtn").classList.remove("hidden");

    $("today").textContent =
        new Date().toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    loadTransactions();
}

function showLogin() {
    currentUser = null;
    transactions = [];

    $("authSection").classList.remove("hidden");
    $("appSection").classList.add("hidden");
    $("logoutBtn").classList.add("hidden");

    $("balance").textContent = formatRupiah(0);
    $("income").textContent = formatRupiah(0);
    $("expense").textContent = formatRupiah(0);
    $("savings").textContent = formatRupiah(0);
    $("totalMoney").textContent = formatRupiah(0);

    $("transactionList").textContent =
        "Belum ada transaksi.";
}

// =====================================
// 4. REGISTER
// =====================================

$("signupBtn").addEventListener("click", async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || password.length < 6) {
        message(
            "authMessage",
            "Isi email dan password minimal 6 karakter.",
            true
        );
        return;
    }

    $("signupBtn").disabled = true;

    try {
        const { data, error } =
            await supabase.auth.signUp({
                email,
                password
            });

        if (error) throw error;

        if (data.session) {
            showDashboard(data.user);
        } else {
            message(
                "authMessage",
                "Akun berhasil dibuat. Periksa email untuk konfirmasi."
            );
        }

    } catch (error) {
        message("authMessage", error.message, true);
    } finally {
        $("signupBtn").disabled = false;
    }
});

// =====================================
// 5. LOGIN
// =====================================

$("authForm").addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    $("loginBtn").disabled = true;

    try {
        const { data, error } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        showDashboard(data.user);

    } catch (error) {
        message("authMessage", error.message, true);
    } finally {
        $("loginBtn").disabled = false;
    }
});

// =====================================
// 6. LOGOUT
// =====================================

$("logoutBtn").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    showLogin();
});

// =====================================
// 7. LOAD DATABASE
// =====================================

async function loadTransactions() {
    if (!currentUser) return;

    $("transactionList").textContent =
        "Memuat transaksi...";

    const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", currentUser.id)
        .order("transaction_date", {
            ascending: false
        })
        .order("created_at", {
            ascending: false
        });

    if (error) {
        $("transactionList").textContent =
            "Gagal memuat: " + error.message;
        return;
    }

    transactions = data || [];

    updateSummary();
    renderTransactions();
}

// =====================================
// 8. HITUNG SALDO
// =====================================

function calculateBalance() {
    let income = 0;
    let expense = 0;
    let savings = 0;

    transactions.forEach(item => {
        const amount = Number(item.amount);

        switch (item.type) {
            case "income":
                income += amount;
                break;

            case "expense":
                expense += amount;
                break;

            case "savings_deposit":
                savings += amount;
                break;

            case "savings_withdrawal":
                savings -= amount;
                break;
        }
    });

    const balance = income - expense - savings;
    const totalMoney = balance + savings;

    return {
        income,
        expense,
        savings,
        balance,
        totalMoney
    };
}

function updateSummary() {
    const result = calculateBalance();

    $("balance").textContent =
        formatRupiah(result.balance);

    $("income").textContent =
        formatRupiah(result.income);

    $("expense").textContent =
        formatRupiah(result.expense);

    $("savings").textContent =
        formatRupiah(result.savings);

    $("totalMoney").textContent =
        formatRupiah(result.totalMoney);
}

// =====================================
// 9. SIMPAN TRANSAKSI
// =====================================

$("transactionForm").addEventListener(
    "submit",
    async event => {
        event.preventDefault();

        if (!currentUser) return;

        const type = $("type").value;
        const amount = Number($("amount").value);
        const date = $("transactionDate").value;
        const category = $("category").value;
        const description =
            $("description").value.trim();

        if (
            !Number.isSafeInteger(amount) ||
            amount <= 0
        ) {
            message(
                "transactionMessage",
                "Nominal harus lebih dari Rp0.",
                true
            );
            return;
        }

        if (!date || date > today() || !description) {
            message(
                "transactionMessage",
                "Periksa tanggal dan keterangan.",
                true
            );
            return;
        }

        const totals = calculateBalance();

        // Cek saldo untuk pengeluaran dan setor tabungan
        if (
            type === "expense" ||
            type === "savings_deposit"
        ) {
            if (amount > totals.balance) {
                message(
                    "transactionMessage",
                    "Saldo tersedia tidak mencukupi.",
                    true
                );
                return;
            }
        }

        // Cek saldo tabungan untuk penarikan
        if (
            type === "savings_withdrawal" &&
            amount > totals.savings
        ) {
            message(
                "transactionMessage",
                "Saldo tabungan tidak mencukupi.",
                true
            );
            return;
        }

        $("saveBtn").disabled = true;

        try {
            const { error } = await supabase
                .from("transactions")
                .insert({
                    user_id: currentUser.id,
                    transaction_date: date,
                    type: type,
                    amount: amount,
                    category: category,
                    description: description
                });

            if (error) throw error;

            $("transactionForm").reset();
            $("transactionDate").value = today();

            message(
                "transactionMessage",
                "Transaksi berhasil disimpan!"
            );

            await loadTransactions();

        } catch (error) {
            message(
                "transactionMessage",
                error.message,
                true
            );
        } finally {
            $("saveBtn").disabled = false;
        }
    }
);

// =====================================
// 10. RIWAYAT TRANSAKSI
// =====================================

function renderTransactions() {
    const list = $("transactionList");
    const selectedMonth = $("monthFilter").value;

    list.replaceChildren();

    const filtered = transactions.filter(item => {
        if (selectedMonth === "all") return true;

        return item.transaction_date.startsWith(
            selectedMonth
        );
    });

    if (filtered.length === 0) {
        list.textContent = "Belum ada transaksi.";
        return;
    }

    filtered.forEach(item => {
        const row = document.createElement("div");
        row.className = "transaction-item";

        const info = document.createElement("div");
        info.className = "transaction-info";

        const title = document.createElement("strong");
        title.textContent = item.description;

        const detail = document.createElement("small");
        detail.textContent =
            item.category + " • " +
            new Date(
                item.transaction_date + "T00:00:00"
            ).toLocaleDateString("id-ID");

        info.append(title, detail);

        const right = document.createElement("div");
        right.style.display = "flex";
        right.style.alignItems = "center";

        const amount = document.createElement("span");
        amount.className = "transaction-amount";

        const positive = [
            "income",
            "savings_withdrawal"
        ].includes(item.type);

        amount.classList.add(
            positive ? "income-text" : "expense-text"
        );

        amount.textContent =
            (positive ? "+" : "-") +
            formatRupiah(Number(item.amount));

        const deleteButton =
            document.createElement("button");

        deleteButton.className = "delete-btn";
        deleteButton.textContent = "Hapus";

        deleteButton.addEventListener("click", () => {
            deleteTransaction(item.id);
        });

        right.append(amount, deleteButton);
        row.append(info, right);
        list.append(row);
    });
}

// =====================================
// 11. HAPUS TRANSAKSI
// =====================================

async function deleteTransaction(id) {
    if (!confirm("Yakin ingin menghapus transaksi ini?")) {
        return;
    }

    const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", id)
        .eq("user_id", currentUser.id);

    if (error) {
        alert("Gagal menghapus: " + error.message);
        return;
    }

    await loadTransactions();
}

// =====================================
// 12. FILTER BULAN
// =====================================

const monthNames = [
    "Januari", "Februari", "Maret",
    "April", "Mei", "Juni",
    "Juli", "Agustus", "September",
    "Oktober", "November", "Desember"
];

for (
    let year = new Date().getFullYear();
    year >= 2025;
    year--
) {
    for (let month = 12; month >= 1; month--) {
        const option =
            document.createElement("option");

        option.value =
            `${year}-${String(month).padStart(2, "0")}`;

        option.textContent =
            `${monthNames[month - 1]} ${year}`;

        $("monthFilter").append(option);
    }
}

$("monthFilter").addEventListener(
    "change",
    renderTransactions
);

// =====================================
// 13. SAAT WEBSITE DIBUKA
// =====================================

$("transactionDate").value = today();

const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();

if (sessionError) {
    message(
        "authMessage",
        sessionError.message,
        true
    );
} else if (sessionData.session) {
    showDashboard(sessionData.session.user);
}

supabase.auth.onAuthStateChange(
    (event, session) => {
        if (event === "SIGNED_OUT") {
            showLogin();
        }
    }
);
