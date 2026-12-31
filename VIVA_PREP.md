# ACRMS — Viva Preparation Guide

**Advanced Customer Record & Financial Management System**
Web Engineering Project | Current stage: Phase 1 (front-end prototype)

This document is your cheat sheet for the viva. It covers what the project is, why it's built this way, how every moving part works, and the questions an examiner is likely to ask — with answers you can give in your own words.

---

## 1. One-line pitch

> "ACRMS is a web app that merges customer record management and personal/business expense tracking into a single dashboard, so users don't have to juggle separate tools for contacts and finances."

---

## 2. Problem Statement (why this exists)

Many small businesses and individuals keep customer records in one place and financial logs in another. That split causes:
- Administrative overhead (switching between tools)
- Poor financial visibility (no single view of who you're spending on/for)
- Inefficient record retrieval

**Goal:** one integrated, intuitive web application that unifies customer management and expense tracking.

---

## 3. Current Scope (be upfront about this)

This is **Phase 1 of a multi-phase plan**. Right now the app is a fully working **front-end prototype**:

| Layer | Current state | Planned (Phase 2+) |
|---|---|---|
| UI | HTML5 + CSS3 + vanilla JS | Same, served from ASP.NET Core `wwwroot` |
| Data storage | Browser `localStorage` | EF Core + SQLite/SQL Server via a real backend |
| API | None — app reads/writes storage directly | ASP.NET Core Web API controllers (`/api/customers`, `/api/expenses`) |
| Auth | Mock login (any username/password accepted, stored in `localStorage`) | ASP.NET Core Identity / cookie auth |

If the examiner asks "is this connected to a database?" — the honest answer is: **not yet, by design**. This phase proves out the full UI/UX and data model with `localStorage` standing in for a real API, so the backend (Phase 2) just has to implement the same contract the front-end already expects.

---

## 4. Core Features

### 4.1 Customer Management
- Add / Edit / Delete customer records: **Name, Email, Contact**
- Customer Directory table with live count ("N customer(s) on record")
- Deleting a customer cascades: any expenses linked to them are also removed (with a confirmation prompt warning the user)

### 4.2 Expense Tracking
- Log an expense: Title/description, Category, Amount, Date — **and a required Customer**
- Every expense is linked to exactly one customer via `customerId` (like a foreign key)
- Edit/Delete any expense
- Categories: Food, Transport, Utilities, Education, Entertainment, Healthcare

### 4.3 Dynamic Summaries & Filtering
- Total expenditure stat card, live transaction count
- Budget tracking: set a max monthly budget; "Remaining" turns red if overspent, and a banner alert appears
- Category breakdown bar chart (Chart.js), recalculated on every filter/add/edit/delete
- Filters: free-text search, category, **customer**, date range — all combinable
- CSV export (includes resolved customer name, not just the ID)

---

## 5. Architecture & File Structure

```
Project-WE/
  wwwroot/
    index.html     → structure/markup only
    css/styles.css  → design system (CSS variables, cards, tabs, tables, forms)
    js/app.js       → all application logic
```

Why split into 3 files instead of one giant HTML file (like the original prototype)?
**Separation of concerns** — markup, presentation, and behavior each live in their own file. This is standard practice and makes the codebase maintainable as it grows (it already roughly doubled in size going from expense-only to expense+customer).

### Why vanilla JavaScript, not React/Vue/Angular?
The course brief specifies HTML5/CSS3/vanilla JS for the frontend, paired with ASP.NET MVC on the backend — this is the classic **server-rendered MVC + progressively-enhanced client** pattern, not a full SPA framework stack. Vanilla JS keeps the project focused on fundamentals (DOM, events, fetch) rather than framework tooling.

---

## 6. Data Model

```
Customer
  id         : int   (primary key)
  name       : string
  email      : string
  contact    : string

Expense
  id         : int   (primary key)
  customerId : int   (foreign key → Customer.id)
  title      : string
  category   : string  (enum-like: Food | Transport | Utilities | Education | Entertainment | Healthcare)
  amount     : decimal
  date       : date (ISO yyyy-mm-dd)
```

This is a classic **one-to-many relationship**: one Customer can have many Expenses. Right now it's enforced in JavaScript (the dropdown only lets you pick an existing customer, and `customerId` is stored as an integer reference); in Phase 2 this becomes an actual EF Core navigation property with a real foreign-key constraint in the database.

---

## 7. Key Technical Concepts (be ready to explain these)

### 7.1 `localStorage` as a persistence stand-in
```js
localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
customers = JSON.parse(localStorage.getItem(STORAGE_KEYS.customers)) || [];
```
- `localStorage` only stores strings, so objects/arrays are serialized with `JSON.stringify` / parsed back with `JSON.parse`.
- It's scoped per-browser, per-origin — it is **not** a substitute for a real database (no multi-user access, no querying, 5-10MB limit). That's exactly why it's being replaced in Phase 2.

### 7.2 Event-driven CRUD
Every form uses `addEventListener("submit", ...)` with `e.preventDefault()` so the browser doesn't do a full page reload/navigation on submit — the JS intercepts it and updates the in-memory array + localStorage instead.

### 7.3 ID generation
```js
function nextId(list) {
    return list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}
```
Finds the current highest ID and adds 1 — simple auto-increment simulation. In the real database this will be handled by EF Core's identity column instead.

### 7.4 Rendering pattern
Each list (customers, expenses) follows: **mutate the array → save to storage → re-render the table from scratch** (`tbody.innerHTML = ""` then rebuild). This is simple and correct for this data size; a production SPA would use a more efficient diffing approach (React/Vue virtual DOM), which is a trade-off worth mentioning if asked about scalability.

### 7.5 XSS protection — `escapeHtml`
```js
function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}
```
User-entered text (customer name, expense title) is piped through this before being inserted into table rows via `innerHTML`. It works by setting `textContent` (which auto-escapes) and reading back the escaped `innerHTML`. **This is a real security concern you should be able to discuss**: without this, a customer named `<script>alert(1)</script>` would execute arbitrary JavaScript (a classic stored XSS vulnerability).

### 7.6 Responsive design
```css
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 24px; }
```
`auto-fit` + `minmax` means the grid automatically collapses from 2 columns to 1 column when the viewport can't fit a 350px-minimum column — no media queries needed for this layout.

### 7.7 Tab navigation (SPA-lite)
```js
function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tabName));
    document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === `${tabName}View`));
}
```
No routing library, no page reload — just toggling a CSS class (`.active`) that shows/hides `<div class="view">` sections. `data-tab` attributes link each button to its corresponding view's `id`.

### 7.8 Chart.js integration
```js
categoryChart = new Chart(ctx, { type: "bar", data: { labels, datasets: [...] }, ... });
```
The chart is destroyed and recreated (`categoryChart.destroy()`) every time the underlying data changes, rather than trying to update it in place — simpler and avoids stale-state bugs, at a small performance cost that's irrelevant at this data scale.

---

## 8. Likely Viva Questions & Model Answers

**Q: Why isn't this connected to a database yet?**
A: This is a staged build. Phase 1 proves the full UI/UX and data relationships client-side using `localStorage` as a stand-in, following the exact contract (`/api/customers`, `/api/expenses`) the real ASP.NET Core Web API will expose in Phase 2. This de-risks the frontend work before the backend exists.

**Q: What's the relationship between Customer and Expense, and how is it enforced?**
A: One-to-many — one customer can have many expenses. It's enforced today by requiring a `customerId` on every expense (the dropdown only offers existing customers) and cascading deletes in JS; in the database it'll be a real foreign key constraint via EF Core.

**Q: What happens if you delete a customer with expenses?**
A: The app warns you ("This customer has linked expenses, which will also be removed") and, if confirmed, cascades the delete to remove their expenses too — preventing orphaned records.

**Q: Is the login real authentication?**
A: No — it's intentionally a mock. It accepts any non-empty username/password and stores the username in `localStorage` purely to gate the dashboard view for this prototype stage. Real authentication (ASP.NET Core Identity, hashed passwords, server-side session/cookie validation) is scoped for Phase 4 of the roadmap.

**Q: How do you prevent XSS given you're injecting data into the DOM?**
A: All user-supplied strings go through an `escapeHtml()` helper before being placed into `innerHTML`, which neutralizes any embedded HTML/script tags.

**Q: Why vanilla JS instead of a framework like React?**
A: The course scope is HTML5/CSS3/vanilla JS on the frontend with ASP.NET MVC as the backend — a classic multi-page/server-rendered architecture, not a SPA framework stack. Vanilla JS also keeps the implementation transparent for a web engineering fundamentals course.

**Q: How will this integrate with ASP.NET MVC / Entity Framework?**
A: Phase 2 scaffolds an ASP.NET Core MVC project with `Customer` and `Expense` models, an EF Core `DbContext`, and migrations against SQLite. `CustomersController`/`ExpensesController` expose the same REST endpoints the frontend already calls conceptually, so only the JS `fetch` calls change (from reading `localStorage` to calling the real API) — the HTML/CSS stay almost untouched.

**Q: What's the MVC pattern and where does it apply here?**
A: Model (data: Customer/Expense), View (Razor views or this static HTML), Controller (handles HTTP requests, talks to the model, returns a view/JSON). Right now the frontend plays all three roles loosely in JS; once the backend exists, Controllers will own data access and the View layer becomes thinner.

**Q: What validation exists, client-side vs server-side?**
A: Client-side: HTML5 `required`, `type="email"`, `type="number"` with `min`/`step`, plus a JS check that an expense must have a customer selected. Server-side validation (Data Annotations on the EF Core models) is planned for Phase 2 — client-side alone is never sufficient since it can be bypassed.

**Q: How would multiple users work?**
A: Today, `localStorage` is shared by whoever's browser it is — no real multi-user isolation. With real auth (Phase 4), each customer/expense record will be scoped to the logged-in user's account in the database.

**Q: What was the hardest part of building this?**
A: Reworking the original expense-only prototype (which called a non-existent `/api/expenses` endpoint and would silently fail) into a working, linked, two-entity system — redesigning the data flow so expenses reference customers, and the filters/chart/export all stay in sync, without breaking the original look and feel.

**Q: What would you improve given more time?**
A: (from the report's Reflection section) Real EF Core + SQL Server persistence, role-based authentication, and richer analytics (acquisition trends, spend trends over time) — all already scoped into the Phase 2–5 roadmap.

---

## 9. Suggested Live Demo Script (2–3 minutes)

1. **Login** — show the mock login, mention it's a placeholder for real auth.
2. **Customers tab** — add a customer, show it appear instantly in the directory table, edit it, show the count update.
3. **Expenses tab** — show the Customer dropdown is populated from what you just added; log an expense against that customer.
4. **Point out the linkage** — in the ledger table, the Customer column shows the name, not just an ID.
5. **Filters** — filter the ledger by that customer, then by category, then combine with a date range.
6. **Budget alert** — set a low budget limit to trigger the red "exceeded" banner live.
7. **Chart** — note it updates live as filters/data change.
8. **Export CSV** — download and mention it resolves customer names, not raw IDs.
9. **Close with the roadmap** — "This is Phase 1 of 7; next is wiring this to a real ASP.NET Core MVC + EF Core backend."

---

## 10. Roadmap Recap (good to mention if asked "what's next")

1. ✅ Front-end prototype (Customer + Expense, linked, localStorage) — **done**
2. ASP.NET Core MVC (.NET 8) + EF Core scaffolding, SQLite migrations
3. Wire frontend to the real API (replace localStorage calls)
4. Real authentication (ASP.NET Core Identity)
5. Advanced features & polish (server-persisted budget, analytics)
6. Testing & QA
7. Report finalization
