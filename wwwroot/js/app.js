/* ACRMS - Phase 1 front-end prototype.
   Data lives in localStorage for now; Phase 2 swaps these calls for real
   /api/customers and /api/expenses endpoints once the ASP.NET Core backend exists. */

const STORAGE_KEYS = {
    user: "acrms_user",
    budget: "acrms_maxBudget",
    customers: "acrms_customers",
    expenses: "acrms_expenses"
};

let customers = [];
let expenses = [];
let categoryChart = null;
let maxBudget = parseFloat(localStorage.getItem(STORAGE_KEYS.budget)) || 50000;

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("date").valueAsDate = new Date();
    document.getElementById("budgetInput").value = maxBudget;
    verifyLoginSession();
    setupTabs();
});

/* ---------- Toasts ---------- */
function showToast(message, type = "success") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 30000);
}

/* ---------- Auth (mock) ---------- */
function verifyLoginSession() {
    const loggedInUser = localStorage.getItem(STORAGE_KEYS.user);
    if (loggedInUser) {
        document.getElementById("loginModal").classList.add("hidden");
        document.getElementById("mainApp").classList.remove("hidden");
        document.getElementById("currentUser").textContent = loggedInUser;
        loadCustomers();
        loadExpenses();
    }
}

function handleLogin() {
    const user = document.getElementById("usernameInput").value.trim();
    const pass = document.getElementById("passwordInput").value.trim();
    if (!user || !pass) { showToast("Please enter both username and password.", "error"); return; }
    localStorage.setItem(STORAGE_KEYS.user, user);
    showToast(`Welcome back, ${user}!`);
    verifyLoginSession();
}

function handleLogout() { localStorage.removeItem(STORAGE_KEYS.user); location.reload(); }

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

/* ---------- Persistence helpers ---------- */
function loadCustomers() {
    customers = JSON.parse(localStorage.getItem(STORAGE_KEYS.customers)) || [];
    renderCustomerTable();
    populateCustomerDropdown();
}

function saveCustomers() {
    localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
}

function loadExpenses() {
    expenses = JSON.parse(localStorage.getItem(STORAGE_KEYS.expenses)) || [];
    fetchExpenses();
}

function saveExpenses() {
    localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(expenses));
}

function nextId(list) {
    return list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

/* ---------- Customer Management ---------- */
document.getElementById("customerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("customerId").value;
    const name = document.getElementById("customerName").value.trim();
    const email = document.getElementById("customerEmail").value.trim();
    const contact = document.getElementById("customerContact").value.trim();

    if (id) {
        const existing = customers.find(c => c.id === parseInt(id));
        existing.name = name;
        existing.email = email;
        existing.contact = contact;
        showToast("Customer updated successfully!");
    } else {
        customers.push({ id: nextId(customers), name, email, contact });
        showToast("Customer added successfully!");
    }
    saveCustomers();
    renderCustomerTable();
    populateCustomerDropdown();
    resetCustomerForm();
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

function deleteCustomer(id) {
    const hasExpenses = expenses.some(e => e.customerId === id);
    if (hasExpenses && !confirm("This customer has linked expenses, which will also be removed. Continue?")) return;
    if (!hasExpenses && !confirm("Are you sure you want to remove this customer?")) return;

    customers = customers.filter(c => c.id !== id);
    expenses = expenses.filter(e => e.customerId !== id);
    saveCustomers();
    saveExpenses();
    renderCustomerTable();
    populateCustomerDropdown();
    fetchExpenses();
    showToast("Customer removed successfully!", "error");
}

function populateCustomerDropdown() {
    const select = document.getElementById("expenseCustomer");
    const current = select.value;
    select.innerHTML = customers.length === 0
        ? `<option value="">-- Add a customer first --</option>`
        : `<option value="">-- Select Customer --</option>` +
          customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    select.value = current;

    // Also keep the ledger's customer filter in sync
    const filter = document.getElementById("filterCustomer");
    const currentFilter = filter.value;
    filter.innerHTML = `<option value="All">All Customers</option>` +
        customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
    filter.value = currentFilter;
}

/* ---------- Expense Tracking ---------- */
function fetchExpenses() {
    const search = document.getElementById("searchInput").value.toLowerCase();
    const category = document.getElementById("filterCategory").value;
    const customerId = document.getElementById("filterCustomer").value;
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;

    let filtered = [...expenses];
    if (search) filtered = filtered.filter(e => e.title.toLowerCase().includes(search));
    if (category && category !== "All") filtered = filtered.filter(e => e.category === category);
    if (customerId && customerId !== "All") filtered = filtered.filter(e => e.customerId === parseInt(customerId));
    if (startDate) filtered = filtered.filter(e => e.date >= startDate);
    if (endDate) filtered = filtered.filter(e => e.date <= endDate);

    renderTable(filtered);
    calculateSummaryAndChart(filtered);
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

function setBudgetLimit() {
    const newLimit = parseFloat(document.getElementById("budgetInput").value);
    if (newLimit > 0) {
        maxBudget = newLimit;
        localStorage.setItem(STORAGE_KEYS.budget, maxBudget);
        fetchExpenses();
        showToast("Monthly budget limit updated successfully!");
    }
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
                backgroundColor: ["#4f46e5", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"],
                borderRadius: 6
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
}

document.getElementById("expenseForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const customerId = document.getElementById("expenseCustomer").value;
    if (!customerId) { showToast("Please select a customer for this expense.", "error"); return; }

    const id = document.getElementById("expenseId").value;
    const payload = {
        id: id ? parseInt(id) : nextId(expenses),
        customerId: parseInt(customerId),
        title: document.getElementById("title").value,
        category: document.getElementById("category").value,
        amount: parseFloat(document.getElementById("amount").value),
        date: document.getElementById("date").value
    };

    if (id) {
        const index = expenses.findIndex(e => e.id === parseInt(id));
        expenses[index] = payload;
    } else {
        expenses.push(payload);
    }
    saveExpenses();
    showToast(id ? "Expense updated successfully!" : "Expense logged successfully!");
    resetForm();
    fetchExpenses();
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

function deleteExpense(id) {
    if (!confirm("Are you sure you want to remove this entry?")) return;
    expenses = expenses.filter(e => e.id !== id);
    saveExpenses();
    showToast("Expense removed successfully!", "error");
    fetchExpenses();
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
