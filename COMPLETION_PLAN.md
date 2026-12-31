# ACRMS — Completion Plan

Advanced Customer Record & Financial Management System
Target stack: ASP.NET Core MVC (.NET 8) + Entity Framework Core + SQLite · HTML5/CSS3/vanilla JS frontend (already built)

---

## 1. Current State (as of today)

**Done — Phase 1, frontend prototype:**
- Location: [`ACRMS/wwwroot`](wwwroot)
- Full Customer CRUD (Name, Email, Contact) with a live directory table.
- Full Expense Tracking CRUD, every expense linked to a customer (one-to-many relationship modeled client-side).
- Cascading delete (removing a customer removes their linked expenses, with confirmation).
- Real-time search/category/customer/date filters (combinable).
- Budget tracking with overspend alert banner.
- Live category-breakdown chart (Chart.js).
- CSV export (resolves customer name, not raw ID).
- Mock login (any username/password), gating the dashboard.
- **Persistence:** `localStorage` only — no backend, no real database yet.

**Not started:** everything backend. No ASP.NET Core project exists yet. This plan starts there.

**Supporting docs already in this folder:** [`VIVA_PREP.md`](VIVA_PREP.md), [`ACRMS-Project-Report.docx`](ACRMS-Project-Report.docx), screenshots in [`docs/screenshots`](docs/screenshots).

---

## 2. Target Architecture

```
ACRMS/
  wwwroot/                 ← existing frontend, served as ASP.NET Core static files (unchanged)
    index.html
    css/styles.css
    js/app.js               ← only file that changes meaningfully (fetch calls replace localStorage calls)
  ACRMS.sln
  ACRMS.Web/                ← ASP.NET Core MVC/API project
    Program.cs
    appsettings.json
    Controllers/
      CustomersController.cs
      ExpensesController.cs
      AccountController.cs   (Phase 4)
    Models/
      Customer.cs
      Expense.cs
      ApplicationUser.cs      (Phase 4)
    Data/
      AppDbContext.cs
      Migrations/
    wwwroot/                 ← symlink/copy target, or ACRMS.Web serves the existing wwwroot directly
  ACRMS.Tests/               (Phase 6)
```

**Why ASP.NET Core MVC serving static files instead of a separate frontend project:** keeps the course's required ASP.NET Core MVC + EF Core stack front and center, while reusing 100% of the already-built and tested UI. The existing `wwwroot` folder just becomes *the* `wwwroot` of the new web project — no rewrite.

---

## 3. Phase 2 — Backend Scaffolding

**Goal:** a running ASP.NET Core MVC project with a real database, empty of business logic wiring to the frontend yet.

1. `dotnet new mvc -n ACRMS.Web` (or Web API template — MVC template is fine since Views aren't required; Controllers can return JSON).
2. Add NuGet packages: `Microsoft.EntityFrameworkCore.Sqlite`, `Microsoft.EntityFrameworkCore.Design`.
3. Define models:
   ```csharp
   public class Customer {
       public int Id { get; set; }
       public string UserId { get; set; }   // owner — set from the authenticated user in Phase 4
       [Required] public string Name { get; set; }
       [Required, EmailAddress] public string Email { get; set; }
       [Required] public string Contact { get; set; }
       public ICollection<Expense> Expenses { get; set; }
   }

   public class Expense {
       public int Id { get; set; }
       public int CustomerId { get; set; }
       public Customer Customer { get; set; }
       [Required] public string Title { get; set; }
       [Required] public string Category { get; set; }
       [Range(1, double.MaxValue)] public decimal Amount { get; set; }
       public DateTime Date { get; set; }
   }
   ```
4. `AppDbContext` with `DbSet<Customer>`, `DbSet<Expense>`, and the FK relationship configured (`OnDelete(DeleteBehavior.Cascade)` to match the frontend's existing cascading-delete behavior).
5. `dotnet ef migrations add InitialCreate` → `dotnet ef database update` against SQLite (`acrms.db`).
6. Copy the existing `ACRMS/wwwroot` contents into `ACRMS.Web/wwwroot` (or point the project's static files root at it).
7. Scaffold empty `CustomersController` and `ExpensesController` as API controllers (`[ApiController]`, `[Route("api/[controller]")]`) with stub actions returning `Ok()`.
8. **Checkpoint:** `dotnet run`, confirm the existing frontend loads at the new URL exactly as it does today (static files only, API not wired yet).

---

## 4. Phase 3 — Real CRUD Endpoints + Wire the Frontend

**Goal:** replace every `localStorage` read/write in `app.js` with real `fetch` calls, with no visible behavior change for the user.

1. Implement full CRUD in `CustomersController`:
   - `GET /api/customers`, `GET /api/customers/{id}`, `POST`, `PUT /api/customers/{id}`, `DELETE /api/customers/{id}`.
   - `DELETE` cascades to that customer's expenses (matches current frontend confirmation UX — keep the confirm dialog client-side, just make the actual delete hit the API).
2. Implement full CRUD in `ExpensesController`:
   - `GET /api/expenses` with optional query params mirroring the existing client-side filters: `search`, `category`, `customerId`, `startDate`, `endDate` — move the filtering logic from JS into a LINQ query so the server does the work.
   - `POST`, `PUT /api/expenses/{id}`, `DELETE /api/expenses/{id}`.
3. In `app.js`:
   - Replace `loadCustomers`/`saveCustomers` and `loadExpenses`/`saveExpenses` with `fetch()` calls to the endpoints above.
   - Keep `STORAGE_KEYS.user` and `STORAGE_KEYS.budget` on `localStorage` for now (auth and budget aren't part of this phase).
4. Add server-side Data Annotations validation (already modeled above) and return `400` with field errors on failure; surface those in the existing toast system.
5. **Checkpoint:** full manual regression of the Phase 1 verification workflow (add/edit/delete customer, add/edit/delete expense, all filters, cascading delete, CSV export) — now against the real database, restarting the server to confirm data survives (something `localStorage` already did, but now it's a shared database).

---

## 5. Phase 4 — Authentication

**Goal:** replace the mock login with real auth; scope data per user.

1. Add `Microsoft.AspNetCore.Identity.EntityFrameworkCore`; extend `AppDbContext` with `IdentityDbContext`.
2. **Decided:** each logged-in user sees only their own customers/expenses. The `UserId` column added to `Customer` in Phase 2 gets set from the authenticated user on create, and every query in `CustomersController`/`ExpensesController` filters by it.
3. Build `AccountController` with register/login/logout actions; switch to cookie authentication.
4. Replace the frontend's `handleLogin`/`handleLogout` mock with real form posts to `/api/account/login` and `/api/account/logout`; keep the same login modal UI.
5. `[Authorize]` on `CustomersController`/`ExpensesController`; filter queries by the authenticated user's ID.
6. **Checkpoint:** two different registered users each see only their own customers/expenses.

---

## 6. Phase 5 — Advanced Features & Polish — ✅ Done

1. ✅ Budget limit persisted server-side: `User.MaxBudget` column + `PUT /api/account/budget`, returned from `register`/`login`/`me`. `localStorage` budget key removed from `app.js` entirely. Verified: changing the limit survives logout → login.
2. ✅ Chart.js and CSV export confirmed still working against the real API responses — no changes needed, they already consume whatever `fetchExpenses()` returns.
3. Stretch goals (per-customer spend history, monthly trend chart) — not done; left as optional, time permitting.

---

## 7. Phase 6 — Testing & QA — ✅ Done

1. ✅ `ACRMS.Tests` (xUnit) added — 13 tests, all passing (`dotnet test`): `AccountControllerTests` (register/login happy path, duplicate username conflict, wrong password, empty password validation, budget update), `CustomersControllerTests` (create sets owner, per-user `GetAll` scoping, cross-user update blocked, cascade delete removes linked expenses), `ExpensesControllerTests` (cross-user customer rejected, category/search/date-range filter correctness, per-user isolation, cross-user delete blocked). Cascade-delete tests use a real open SQLite connection (not EF's InMemory provider) so `ON DELETE CASCADE` is actually exercised, matching production.
2. ✅ Manual regression in the running app: registered a second user, confirmed they see zero of the first user's customers/expenses (two-user isolation holds); logged-out access to `/api/account/me` correctly returns 401.
3. ✅ Responsive check at 375×812 (mobile) — cards stack, buttons go full-width, no horizontal scroll or clipped elements.

---

## 8. Phase 7 — Report & Submission Finalization — ✅ Done

1. ✅ [`ACRMS-Project-Report.docx`](ACRMS-Project-Report.docx) regenerated: Design section now describes the real ASP.NET Core MVC + EF Core backend, cookie auth, cascade delete, and the Swiss mono UI; Output section has 5 fresh screenshots from the connected app running against the real database; Reflection section covers what actually shipped, including the SDK-environment constraint and the record-validation bug found along the way.
2. ✅ [`VIVA_PREP.md`](VIVA_PREP.md) fully rewritten: every "not yet, by design" answer (database, auth, isolation) now describes the real implementation, with new sections on cookie auth/password hashing, per-user isolation, cascade delete, the `EnsureCreated()` trade-off, and the Swiss mono design system.
3. ✅ Final clean demo run-through completed end to end against the running app (register → add customers/expenses → filters → budget alert → logout/login persistence).

---

## 9. Decisions

- **Multi-tenancy — decided:** each logged-in user only sees their own customers/expenses.
- **Hosting for the viva:** running locally via `dotnet run` is enough for a live demo — confirm that's all that's needed (no deployment required)?
- **Timeline:** no committed deadline is currently on record for this phase — say if there is one so the phases above can be paced accordingly.
