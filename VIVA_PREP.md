# ACRMS — Viva Preparation Guide

**Advanced Customer Record & Financial Management System**
Web Engineering Project | Current stage: all phases complete (full-stack, tested, deployed locally)

This document is your cheat sheet for the viva. It covers what the project is, why it's built this way, how every moving part works, and the questions an examiner is likely to ask — with answers you can give in your own words.

---

## 1. One-line pitch

> "ACRMS is a full-stack web app that merges customer record management and personal/business expense tracking into a single dashboard, with real accounts so each user's data stays private to them — no more juggling separate tools for contacts and finances."

---

## 2. Problem Statement (why this exists)

Many small businesses and individuals keep customer records in one place and financial logs in another. That split causes:
- Administrative overhead (switching between tools)
- Poor financial visibility (no single view of who you're spending on/for)
- Inefficient record retrieval

**Goal:** one integrated, intuitive web application that unifies customer management and expense tracking, with each user's data properly isolated.

---

## 3. Current Scope

The app is a **complete full-stack system**, not a prototype:

| Layer | Implementation |
|---|---|
| UI | HTML5 + CSS3 + vanilla JS, served as static files from ASP.NET Core |
| Data storage | SQLite via Entity Framework Core 8 (`acrms.db`) |
| API | ASP.NET Core Web API controllers (`/api/account`, `/api/customers`, `/api/expenses`) |
| Auth | Real registration/login with hashed passwords, cookie-based sessions |
| Multi-tenancy | Per-user data isolation — every query is scoped to the logged-in user |
| Tests | xUnit suite (13 tests) covering CRUD, validation, isolation, cascade delete |

If the examiner asks "is this connected to a database?" or "is the login real?" — the answer to both is **yes**, with specifics covered in sections 6 and 7 below.

---

## 4. Core Features

### 4.1 Authentication
- Register a new account (username + password); passwords are salted/hashed with ASP.NET Core's `PasswordHasher<User>`, never stored in plain text
- Login/logout via a secure, HTTP-only auth cookie
- Every API endpoint except register/login is `[Authorize]`-protected

### 4.2 Customer Management
- Add / Edit / Delete customer records: **Name, Email, Contact** — scoped to the logged-in user
- Customer Directory table with live count ("N customer(s) on record")
- Deleting a customer cascades at the **database level** (`ON DELETE CASCADE`): any expenses linked to them are also removed, with a client-side confirmation prompt

### 4.3 Expense Tracking
- Log an expense: Title/description, Category, Amount, Date — **and a required Customer**
- Every expense is linked to exactly one customer via a real foreign key (`CustomerId`)
- Edit/Delete any expense
- Categories: Food, Transport, Utilities, Education, Entertainment, Healthcare

### 4.4 Dynamic Summaries & Filtering
- Total expenditure stat card, live transaction count
- Budget tracking: set a max monthly budget (persisted server-side per user); "Remaining" turns red if overspent, and a banner alert appears
- Category breakdown bar chart (Chart.js), recalculated on every filter/add/edit/delete
- Filters: free-text search, category, **customer**, date range — all combinable, executed server-side via LINQ
- CSV export (includes resolved customer name, not just the ID)

---

## 5. Architecture & File Structure

```
ACRMS/
  ACRMS.Web/                      ← the ASP.NET Core MVC (.NET 8) project — run this
    Models/
      User.cs                     ← Id, Username, PasswordHash, MaxBudget
      Customer.cs                 ← Id, UserId (FK), Name, Email, Contact
      Expense.cs                  ← Id, CustomerId (FK), Title, Category, Amount, Date
    Data/
      AppDbContext.cs             ← DbSets + cascade-delete FK configuration
    Controllers/
      AccountController.cs        ← register / login / logout / me / budget
      CustomersController.cs      ← per-user CRUD
      ExpensesController.cs       ← per-user CRUD + filtering
    Program.cs                    ← EF Core + cookie auth + JSON + static files wiring
    wwwroot/
      index.html                  ← structure/markup only
      css/styles.css              ← Swiss mono design system
      js/app.js                   ← all application logic (calls the real API)
  ACRMS.Tests/                     ← xUnit test project (13 tests, all passing)
```

### Why ASP.NET Core MVC serving static files, instead of a separate SPA project?
Keeps the course's required ASP.NET Core MVC + EF Core stack front and center while reusing the already-built UI unchanged. `wwwroot` is served directly by the same project that hosts the API — no separate frontend build step, no CORS to configure.

### Why vanilla JavaScript, not React/Vue/Angular?
The course brief specifies HTML5/CSS3/vanilla JS on the frontend, paired with ASP.NET Core MVC on the backend — the classic **server-rendered MVC + progressively-enhanced client** pattern, not a SPA framework stack. Vanilla JS keeps the project focused on fundamentals (DOM, events, `fetch`) rather than framework tooling.

---

## 6. Data Model

```
User
  Id            : int    (primary key)
  Username      : string (unique, indexed)
  PasswordHash  : string (never plain text)
  MaxBudget     : decimal (default 50000)

Customer
  Id         : int    (primary key)
  UserId     : int    (foreign key → User.Id, cascade delete)
  Name       : string
  Email      : string
  Contact    : string

Expense
  Id         : int    (primary key)
  CustomerId : int    (foreign key → Customer.Id, cascade delete)
  Title      : string
  Category   : string  (Food | Transport | Utilities | Education | Entertainment | Healthcare)
  Amount     : decimal
  Date       : DateOnly
```

This is two real **one-to-many relationships** — one User has many Customers, one Customer has many Expenses — both enforced by actual foreign-key constraints in SQLite, configured in `AppDbContext.OnModelCreating` with `.OnDelete(DeleteBehavior.Cascade)`. Deleting a User's test data, or a Customer, genuinely removes the dependent rows at the database engine level; it isn't simulated in application code.

---

## 7. Key Technical Concepts (be ready to explain these)

### 7.1 Cookie authentication + password hashing
```csharp
var hash = _hasher.HashPassword(user, dto.Password);
// ...
var result = _hasher.VerifyHashedPassword(user, user.PasswordHash, dto.Password);
```
`PasswordHasher<T>` (from the ASP.NET Core Identity namespace, available in any Web SDK project with no extra package) salts and hashes the password with PBKDF2 — the raw password is never stored or compared directly. On success, a `ClaimsIdentity` carrying the username and user id is signed into an HTTP-only cookie via `HttpContext.SignInAsync`.

### 7.2 Per-user data isolation
```csharp
private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

var customers = await _db.Customers
    .Where(c => c.UserId == CurrentUserId)
    .ToListAsync();
```
Every single query in `CustomersController` and `ExpensesController` filters by the authenticated user's id, read from the auth cookie's claims. Updating or deleting a record that belongs to someone else returns `404 Not Found` (not `403`), so an attacker can't even confirm another user's record IDs exist.

### 7.3 Cascading delete at the database level
Configured once in `AppDbContext`:
```csharp
modelBuilder.Entity<Expense>()
    .HasOne(e => e.Customer)
    .WithMany(c => c.Expenses)
    .HasForeignKey(e => e.CustomerId)
    .OnDelete(DeleteBehavior.Cascade);
```
This generates a real `ON DELETE CASCADE` constraint in SQLite. Deleting a customer removes their expenses automatically — not via application-level cleanup code, but by the database engine itself. The test suite verifies this against a real (non-fake) SQLite connection specifically so this behaviour is genuinely exercised, not assumed.

### 7.4 A record-validation gotcha (worth mentioning if asked about debugging)
The first version of the request DTOs looked like:
```csharp
public record CustomerDto([property: Required, MaxLength(100)] string Name, ...);
```
ASP.NET Core's model validator throws `InvalidOperationException` at request time for this exact pattern — validation metadata with a `property:` target isn't supported on record primary-constructor parameters. The fix was simply to drop the target specifier:
```csharp
public record CustomerDto([Required, MaxLength(100)] string Name, ...);
```
This only surfaced once the backend was actually running against a real request, which is a good talking point about the limits of code review versus execution.

### 7.5 `EnsureCreated()` instead of migrations
```csharp
db.Database.EnsureCreated();
```
Used instead of formal EF Core migrations because development began on a machine with no `.NET SDK` installed (only the runtime), so `dotnet ef` tooling wasn't available to generate/apply migrations. `EnsureCreated()` still creates the full real schema (tables, FKs, indexes) from the model on first run — the trade-off is that it can't incrementally evolve an existing schema the way migrations can, which is flagged as a natural next improvement.

### 7.6 Event-driven CRUD via `fetch`
Every form still uses `addEventListener("submit", ...)` with `e.preventDefault()`, but the handler now calls the real API:
```js
const res = await fetch(`${API_BASE}/customers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
});
```
camelCase JSON naming is configured globally (`AddJsonOptions`) so the C# `CustomerId` property serializes as `customerId`, matching the frontend's field names with no manual mapping.

### 7.7 XSS protection — `escapeHtml`
```js
function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}
```
User-entered text (customer name, expense title) is piped through this before being inserted into table rows via `innerHTML`. Without it, a customer named `<script>alert(1)</script>` would execute arbitrary JavaScript (stored XSS).

### 7.8 Responsive design
```css
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 24px; }
```
`auto-fit` + `minmax` means the grid automatically collapses from 2 columns to 1 column when the viewport can't fit a 350px-minimum column — no media queries needed. Re-verified at a 375×812 mobile viewport with no clipping.

### 7.9 Tab navigation (SPA-lite)
No routing library, no page reload — just toggling a CSS class (`.active`) that shows/hides `<div class="view">` sections, linked via `data-tab` attributes.

### 7.10 Chart.js integration
The chart is destroyed and recreated (`categoryChart.destroy()`) every time the underlying data changes, rather than updated in place — simpler and avoids stale-state bugs at this data scale.

### 7.11 The "Swiss mono" design system
A deliberate visual identity applied consistently across the whole app: pure black/white surfaces, sharp 2px corners, monospace font for all numeric/data values, uppercase tracked labels, and a single red accent reserved strictly for alerts and destructive actions (Delete/Remove/Logout, the overspend banner). No gradients, no shadows — a conscious design choice, not a default framework look.

---

## 8. Likely Viva Questions & Model Answers

**Q: Is this connected to a real database?**
A: Yes — ASP.NET Core MVC (.NET 8) with Entity Framework Core 8, against a SQLite database (`acrms.db`). Three related tables (Users, Customers, Expenses) with real foreign keys and cascade-delete constraints.

**Q: Is the login real authentication?**
A: Yes. Users register with a username/password; the password is hashed with `PasswordHasher<User>` (PBKDF2, salted) and never stored in plain text. Login verifies the hash and signs a claims-based identity into an HTTP-only cookie. Every data endpoint requires that cookie (`[Authorize]`).

**Q: What's the relationship between Customer and Expense, and how is it enforced?**
A: One-to-many, enforced by a real foreign key (`Expense.CustomerId → Customer.Id`) with `ON DELETE CASCADE` configured in `AppDbContext`. It's not simulated — SQLite itself removes the dependent expense rows when a customer is deleted.

**Q: How does multi-user data isolation work?**
A: Every Customer and Expense row carries (directly or transitively) a `UserId`. Every controller action filters its query by `CurrentUserId`, read from the authenticated user's claims — never from a client-supplied value. Verified both by automated tests and by manually registering a second account and confirming it sees zero of the first account's data.

**Q: What happens if you delete a customer with expenses?**
A: The UI warns you ("This customer has linked expenses, which will also be removed") and, on confirmation, calls `DELETE /api/customers/{id}`; the database's cascade constraint removes the linked expenses automatically — not application code looping over them.

**Q: How do you prevent XSS given you're injecting data into the DOM?**
A: All user-supplied strings go through an `escapeHtml()` helper before being placed into `innerHTML`, neutralizing any embedded HTML/script tags. Separately, server-side Data Annotations (`[Required]`, `[MaxLength]`, `[EmailAddress]`) validate every DTO before it reaches the database.

**Q: Why vanilla JS instead of a framework like React?**
A: The course scope is HTML5/CSS3/vanilla JS on the frontend with ASP.NET Core MVC as the backend — a classic server-rendered architecture, not a SPA framework stack. It also keeps the implementation transparent for a web engineering fundamentals course.

**Q: What's the MVC pattern and where does it apply here?**
A: Model (`User`/`Customer`/`Expense` + `AppDbContext`), View (the static HTML/CSS/JS, since this is an API-style MVC project returning JSON rather than Razor views), Controller (`AccountController`/`CustomersController`/`ExpensesController` — handle HTTP requests, enforce authorization/ownership, talk to the DbContext, return JSON).

**Q: What validation exists, client-side vs server-side?**
A: Client-side: HTML5 `required`, `type="email"`, `type="number"` with `min`/`step`. Server-side: Data Annotations on the request DTOs (`[Required]`, `[MaxLength]`, `[EmailAddress]`, `[Range]`), enforced regardless of what the client sends — client-side validation alone is never sufficient since it can be bypassed.

**Q: How is this tested?**
A: An xUnit test project (`ACRMS.Tests`, 13 tests, all passing) covers controller CRUD happy paths, validation failures, cross-user isolation, and cascading delete. The cascade-delete and isolation tests run against a real, temporarily-open SQLite connection rather than EF Core's InMemory provider, specifically so real foreign-key behaviour is exercised, not faked.

**Q: What was the hardest part of building this?**
A: Two things stand out: (1) the development machine had no .NET SDK installed and two automated install attempts were blocked by the coding assistant's own safety system, so the entire backend was hand-written and verified by inspection before it could even be compiled, then built successfully on the first try once a per-user SDK install succeeded; (2) a subtle ASP.NET Core validation bug where `[property: Required]` on a record's constructor parameter throws at request time — only discoverable by actually running the app, not by reading the code.

**Q: What would you improve given more time?**
A: Switch `EnsureCreated()` to real EF Core migrations now that the SDK is available, add per-customer spend-history/trend analytics, and deploy the app somewhere reachable beyond a local `dotnet run` for access outside a live demo.

---

## 9. Suggested Live Demo Script (2–3 minutes)

1. **Register** — show the Register flow creating a brand-new account with a real password.
2. **Customers tab** — add a customer, show it appear instantly in the directory table, edit it, show the count update.
3. **Expenses tab** — show the Customer dropdown populated from what you just added; log an expense against that customer.
4. **Point out the linkage** — in the ledger table, the Customer column shows the name, not just an ID.
5. **Filters** — filter the ledger by that customer, then by category, then combine with a date range.
6. **Budget** — set a low budget limit to trigger the red "exceeded" banner live; mention it's persisted server-side, not in the browser.
7. **Logout / login** — log out and back in, show the data (and budget limit) is still there — it's a real database, not browser storage.
8. **(Optional) Two-user isolation** — register a second account live and show it starts with zero customers/expenses.
9. **Chart + CSV export** — note the chart updates live; export CSV and mention it resolves customer names, not raw IDs.
10. **Close** — "All seven planned phases are complete: real backend, real auth, an automated test suite, and a deliberately designed UI."

---

## 10. Roadmap Recap (all phases complete)

1. ✅ Front-end prototype (Customer + Expense, linked)
2. ✅ ASP.NET Core MVC (.NET 8) + EF Core scaffolding, SQLite schema
3. ✅ Real CRUD wired to the frontend (replaced localStorage with `fetch` calls)
4. ✅ Real authentication (cookie-based, hashed passwords, per-user isolation)
5. ✅ Advanced features & polish (server-persisted budget, UI redesign)
6. ✅ Testing & QA (13 passing xUnit tests, manual regression, mobile check)
7. ✅ Report & submission finalization (this document + the project report)
