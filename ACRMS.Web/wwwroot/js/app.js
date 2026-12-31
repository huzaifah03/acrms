/* ACRMS - Phase 5: fully wired to the real ASP.NET Core Web API,
   including the per-user budget limit (no more localStorage). */

const API_BASE = "/api";

let customers = [];
let expenses = [];
let categoryChart = null;
let maxBudget = 50000;

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("date").valueAsDate = new Date();
    setupTabs();
    verifyLoginSession();
});

/* ---------- Toasts ---------- */
function showToast(message, type = "success") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

async function readError(res, fallback) {
    try {
        const body = await res.json();
        return body.error || fallback;
    } catch {
        return fallback;
    }
}

/* ---------- Auth (real, cookie-based) ---------- */
async function verifyLoginSession() {
    const res = await fetch(`${API_BASE}/account/me`);
    if (res.ok) {
        const data = await res.json();
        await enterApp(data.username, data.maxBudget);
    }
}

async function handleLogin() {
    const username = document.getElementById("usernameInput").value.trim();
    const password = document.getElementById("passwordInput").value.trim();
    if (!username || !password) { showToast("Please enter both username and password.", "error"); return; }

    const res = await fetch(`${API_BASE}/account/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
    });
    if (!res.ok) { showToast(await readError(res, "Invalid username or password."), "error"); return; }

    const data = await res.json();
    showToast(`Welcome back, ${data.username}!`);
    await enterApp(data.username, data.maxBudget);
}

async function handleRegister() {
    const username = document.getElementById("usernameInput").value.trim();
    const password = document.getElementById("passwordInput").value.trim();
    if (!username || !password) { showToast("Please enter both username and password.", "error"); return; }

    const res = await fetch(`${API_BASE}/account/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
    });
    if (!res.ok) { showToast(await readError(res, "Could not register."), "error"); return; }

    const data = await res.json();
    showToast(`Account created. Welcome, ${data.username}!`);
    await enterApp(data.username, data.maxBudget);
}

async function handleLogout() {
    await fetch(`${API_BASE}/account/logout`, { method: "POST" });
    location.reload();
}

async function enterApp(username, budget) {
    document.getElementById("loginModal").classList.add("hidden");
    document.getElementById("mainApp").classList.remove("hidden");
    document.getElementById("currentUser").textContent = username;
    maxBudget = budget ?? 50000;
    document.getElementById("budgetInput").value = maxBudget;
    await loadCustomers();
    await fetchExpenses();
}

/* ---------- Tabs ---------- */
function setupTabs() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
}

function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tabName));
    document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === `${tabName}View`));
}

/* ---------- Customer Management ---------- */
async function loadCustomers() {
    const res = await fetch(`${API_BASE}/customers`);
    customers = res.ok ? await res.json() : [];
    renderCustomerTable();
    populateCustomerDropdown();
}

document.getElementById("customerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("customerId").value;
    const payload = {
        name: document.getElementById("customerName").value.trim(),
        email: document.getElementById("customerEmail").value.trim(),
        contact: document.getElementById("customerContact").value.trim()
    };

    const url = id ? `${API_BASE}/customers/${id}` : `${API_BASE}/customers`;
    const res = await fetch(url, {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    if (!res.ok) { showToast(await readError(res, "Could not save customer."), "error"); return; }

    showToast(id ? "Customer updated successfully!" : "Customer added successfully!");
    resetCustomerForm();
    await loadCustomers();
    await fetchExpenses();
});

function renderCustomerTable() {
    const tbody = document.getElementById("customerTableBody");
    tbody.innerHTML = "";
    document.getElementById("customerCountDisplay").textContent = `${customers.length} customer(s) on record`;

    if (customers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding: 30px; color: var(--text-muted);">No customers yet. Add one to get started.</td></tr>`;
        return;
    }
    customers.forEach(c => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${escapeHtml(c.name)}</strong></td>
            <td>${escapeHtml(c.email)}</td>
            <td>${escapeHtml(c.contact)}</td>
            <td>
                <div class="action-btns">
                    <button class="btn-warning" onclick="populateCustomerEditForm(${c.id})">Edit</button>
                    <button class="btn-danger" onclick="deleteCustomer(${c.id})">Remove</button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function populateCustomerEditForm(id) {
    const customer = customers.find(c => c.id === id);
    if (!customer) return;
    document.getElementById("customerId").value = customer.id;
    document.getElementById("customerName").value = customer.name;
    document.getElementById("customerEmail").value = customer.email;
    document.getElementById("customerContact").value = customer.contact;
    document.getElementById("customerFormHeading").textContent = "Edit Customer";
    document.getElementById("customerSaveBtn").textContent = "Update Customer";
    document.getElementById("customerCancelBtn").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetCustomerForm() {
    document.getElementById("customerForm").reset();
    document.getElementById("customerId").value = "";
    document.getElementById("customerFormHeading").textContent = "Add New Customer";
    document.getElementById("customerSaveBtn").textContent = "Add Customer";
    document.getElementById("customerCancelBtn").classList.add("hidden");
}

async function deleteCustomer(id) {
    const hasExpenses = expenses.some(e => e.customerId === id);
    if (hasExpenses && !confirm("This customer has linked expenses, which will also be removed. Continue?")) return;
    if (!hasExpenses && !confirm("Are you sure you want to remove this customer?")) return;

    const res = await fetch(`${API_BASE}/customers/${id}`, { method: "DELETE" });
    if (!res.ok) { showToast(await readError(res, "Could not remove customer."), "error"); return; }

    showToast("Customer removed successfully!", "error");
    await loadCustomers();
    await fetchExpenses();
}

function populateCustomerDropdown() {
    const select = document.getElementById("expenseCustomer");
    const current = select.value;
    select.innerHTML = customers.length === 0
        ? `<option value="">-- Add a customer first --</option>`
        : `<option value="">-- Select Customer --</option>` +
          customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    select.value = current;

    const filter = document.getElementById("filterCustomer");
    const currentFilter = filter.value;
    filter.innerHTML = `<option value="All">All Customers</option>` +
        customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    filter.value = currentFilter;
}

/* ---------- Expense Tracking ---------- */
async function fetchExpenses() {
    const params = new URLSearchParams();
    const search = document.getElementById("searchInput").value;
    const category = document.getElementById("filterCategory").value;
    const customerId = document.getElementById("filterCustomer").value;
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;

    if (search) params.append("search", search);
    if (category && category !== "All") params.append("category", category);
    if (customerId && customerId !== "All") params.append("customerId", customerId);
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);

    const res = await fetch(`${API_BASE}/expenses?${params.toString()}`);
    expenses = res.ok ? await res.json() : [];
    renderTable(expenses);
    calculateSummaryAndChart(expenses);
}

function customerName(customerId) {
    const c = customers.find(c => c.id === customerId);
    return c ? c.name : "Unknown";
}

function renderTable(list) {
    const tbody = document.getElementById("expenseTableBody");
    tbody.innerHTML = "";
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 30px; color: var(--text-muted);">No matching expense records found.</td></tr>`;
        return;
    }
    list.forEach(item => {
        const dateStr = new Date(item.date).toLocaleDateString();
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${dateStr}</td>
            <td>${escapeHtml(customerName(item.customerId))}</td>
            <td><strong>${escapeHtml(item.title)}</strong></td>
            <td><span class="badge">${escapeHtml(item.category)}</span></td>
            <td><strong>Rs. ${item.amount.toFixed(2)}</strong></td>
            <td>
                <div class="action-btns">
                    <button class="btn-warning" onclick="populateEditForm(${item.id})">Edit</button>
                    <button class="btn-danger" onclick="deleteExpense(${item.id})">Remove</button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function calculateSummaryAndChart(list) {
    const total = list.reduce((sum, item) => sum + item.amount, 0);
    document.getElementById("totalAmountDisplay").textContent = `Rs. ${total.toFixed(2)}`;
    document.getElementById("expenseCountDisplay").textContent = `${list.length} recorded transaction(s)`;

    const remaining = maxBudget - total;
    document.getElementById("maxBudgetDisplay").textContent = `Rs. ${maxBudget.toFixed(2)}`;
    const remDisplay = document.getElementById("remainingBudgetDisplay");
    remDisplay.textContent = `Rs. ${remaining.toFixed(2)}`;
    remDisplay.style.color = remaining < 0 ? "var(--danger)" : "var(--success)";

    document.getElementById("overspendAlert").style.display = total > maxBudget ? "block" : "none";

    const categoryTotals = {};
    list.forEach(item => { categoryTotals[item.category] = (categoryTotals[item.category] || 0) + item.amount; });
    renderBarChart(Object.keys(categoryTotals), Object.values(categoryTotals));
}

async function setBudgetLimit() {
    const newLimit = parseFloat(document.getElementById("budgetInput").value);
    if (!(newLimit > 0)) return;

    const res = await fetch(`${API_BASE}/account/budget`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxBudget: newLimit })
    });
    if (!res.ok) { showToast(await readError(res, "Could not update budget."), "error"); return; }

    maxBudget = newLimit;
    calculateSummaryAndChart(expenses);
    showToast("Monthly budget limit updated successfully!");
}

function renderBarChart(labels, dataValues) {
    const ctx = document.getElementById("expenseChart").getContext("2d");
    if (categoryChart) categoryChart.destroy();
    categoryChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels: labels,
            datasets: [{
                label: "Spending (Rs.)",
                data: dataValues,
                backgroundColor: ["#000000", "#3a3a3a", "#6b6b6b", "#9b9b9b", "#e11d2e", "#000000"],
                borderRadius: 0
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
}

document.getElementById("expenseForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const customerId = document.getElementById("expenseCustomer").value;
    if (!customerId) { showToast("Please select a customer for this expense.", "error"); return; }

    const id = document.getElementById("expenseId").value;
    const payload = {
        customerId: parseInt(customerId),
        title: document.getElementById("title").value,
        category: document.getElementById("category").value,
        amount: parseFloat(document.getElementById("amount").value),
        date: document.getElementById("date").value
    };

    const url = id ? `${API_BASE}/expenses/${id}` : `${API_BASE}/expenses`;
    const res = await fetch(url, {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    if (!res.ok) { showToast(await readError(res, "Could not save expense."), "error"); return; }

    showToast(id ? "Expense updated successfully!" : "Expense logged successfully!");
    resetForm();
    await fetchExpenses();
});

function populateEditForm(id) {
    const expense = expenses.find(e => e.id === id);
    if (!expense) return;
    document.getElementById("expenseId").value = expense.id;
    document.getElementById("expenseCustomer").value = expense.customerId;
    document.getElementById("title").value = expense.title;
    document.getElementById("category").value = expense.category;
    document.getElementById("amount").value = expense.amount;
    document.getElementById("date").value = expense.date;
    document.getElementById("formHeading").textContent = "Edit Expense Entry";
    document.getElementById("saveBtn").textContent = "Update Expense";
    document.getElementById("cancelBtn").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
    document.getElementById("expenseForm").reset();
    document.getElementById("expenseId").value = "";
    document.getElementById("date").valueAsDate = new Date();
    document.getElementById("formHeading").textContent = "Log New Expense";
    document.getElementById("saveBtn").textContent = "Add Expense";
    document.getElementById("cancelBtn").classList.add("hidden");
}

async function deleteExpense(id) {
    if (!confirm("Are you sure you want to remove this entry?")) return;
    const res = await fetch(`${API_BASE}/expenses/${id}`, { method: "DELETE" });
    if (!res.ok) { showToast(await readError(res, "Could not remove expense."), "error"); return; }

    showToast("Expense removed successfully!", "error");
    await fetchExpenses();
}

function resetFilters() {
    document.getElementById("searchInput").value = "";
    document.getElementById("filterCategory").value = "All";
    document.getElementById("filterCustomer").value = "All";
    document.getElementById("startDate").value = "";
    document.getElementById("endDate").value = "";
    fetchExpenses();
}

function exportToCSV() {
    if (expenses.length === 0) { showToast("No expense data available to export.", "error"); return; }
    let csvContent = "ID,Date,Customer,Description,Category,Amount (Rs.)\n";
    expenses.forEach(e => {
        csvContent += `${e.id},${e.date},"${customerName(e.customerId)}","${e.title}",${e.category},${e.amount}\n`;
    });
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Expense_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    showToast("Expense report exported to CSV successfully!");
}

/* ---------- Utils ---------- */
function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}
