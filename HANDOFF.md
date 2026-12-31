# ACRMS — Session Handoff

Paste this whole file into a new Claude Code session (on the machine where you have admin
rights) to pick up exactly where the previous session left off.

## 1. What this project is

**ACRMS** (Advanced Customer Record & Financial Management System) — a Web Engineering
course project. Customer + Expense tracking web app.

- `ACRMS.Web/` — the real backend: **ASP.NET Core MVC (.NET 8) + EF Core + SQLite**, with
  cookie-based auth and per-user data isolation. This is the project to run.
- `wwwroot/` (top-level, outside `ACRMS.Web/`) — an older **static-only** copy of the
  frontend used during early prototyping (localStorage, no backend). Ignore it; it's kept
  only for history. Everything live lives in `ACRMS.Web/wwwroot/`.
- `COMPLETION_PLAN.md` — the full phase-by-phase roadmap (Phases 2–7).
- `VIVA_PREP.md` — viva/defense cheat sheet (architecture, Q&A, demo script).
- `ACRMS-Project-Report.docx` — the course report document.

There is a second, **completely unrelated** project ("PaaniLink") that used to live next to
this one in the same parent folder, with its own separate git repo. It is **not** part of
this repository and not your concern here.

## 2. Current status (as of this handoff)

Everything is **built, wired, and already verified working end-to-end** on the previous
machine:

- Full backend hand-written: `Models/` (User, Customer, Expense), `Data/AppDbContext.cs`
  (EF Core, cascade-delete FKs, unique username index), `Program.cs` (cookie auth, JSON
  camelCase, `EnsureCreated()` instead of migrations — see note below), and three
  controllers: `AccountController` (register/login/logout/me), `CustomersController`,
  `ExpensesController` (both scoped per-user via the auth cookie's claim).
- Frontend (`ACRMS.Web/wwwroot/js/app.js`) fully rewired from the original localStorage
  prototype to call the real `/api/account/*`, `/api/customers`, `/api/expenses` endpoints.
  Only the budget max-limit is deliberately still client-side (`localStorage`) — that's an
  intentional Phase 5 scope decision, not an oversight.
- Login screen has both **Login** and **Register** buttons (no users are pre-seeded).
- **Verified by hand in a real browser, on the machine that built this**: `dotnet build`
  (0 errors), register a new account, login/logout, add/edit/delete customers, add/edit
  linked expenses, ledger + chart + budget-overspend alert all update correctly, and data
  persists correctly across logout → login (cookie session + SQLite both confirmed working).
- One real bug was found and fixed during that verification: the `CustomerDto`/`ExpenseDto`
  record validation attributes originally used `[property: Required, ...]` syntax, which
  ASP.NET Core rejects for record primary-constructor parameters (throws
  `InvalidOperationException` at request time). Fixed by removing the `property:` target
  specifier (plain `[Required, ...]` on the parameter). If you ever add new DTO records,
  remember: **no `property:` target on record constructor parameters**.

So: this is **not a "finish the build" handoff** — it's a "continue from a complete,
tested Phase 2–4" handoff. If the SDK issue that originally motivated moving to a second
machine is no longer relevant, that's fine; this doc still tells you exactly where things
stand.

## 3. Setup on a fresh machine

```powershell
git clone <THIS_REPO_URL>
cd ACRMS/ACRMS.Web
dotnet restore
dotnet build
dotnet run
```

Open `http://localhost:5080`, click **Register**, create an account, and use the app.
The SQLite file `acrms.db` is created automatically on first run (via `EnsureCreated()`)
and is gitignored — you'll start with an empty database.

Requires **.NET 8 SDK** (not just the runtime). Check with `dotnet --version`. If missing,
install from https://dotnet.microsoft.com/download (with admin rights this is a normal
one-click installer — no workaround needed).

## 4. What's left (per `COMPLETION_PLAN.md`)

Phases 2–4 (backend scaffolding, real CRUD + frontend wiring, authentication) are **done**.
What remains, roughly in order:

- **Phase 5 — Advanced features & polish**: anything not yet covered (the plan file has
  specifics — re-read it for the exact list; budget-limit persistence server-side was
  explicitly deferred to this phase).
- **Phase 6 — Testing & QA**: broader manual/automated testing pass beyond the smoke test
  already done.
- **Phase 7 — Report & submission finalization**: finalize `ACRMS-Project-Report.docx`
  against the final build, double-check it matches the actually-shipped feature set.

Two open items noted in `COMPLETION_PLAN.md`'s decisions section that may still need a
call: hosting for the viva (local `dotnet run` was assumed sufficient — confirm), and no
committed deadline was on record as of this handoff.

## 5. Conventions / things to know

- Multi-tenancy: **per-user data isolation** (decided) — every Customer/Expense query is
  scoped to the logged-in user via the `UserId` FK and the auth cookie's
  `ClaimTypes.NameIdentifier` claim. Don't remove that scoping.
- JSON naming is camelCase globally (`AddJsonOptions`), matching the frontend's existing
  field names — keep new DTOs consistent with that.
- `EnsureCreated()` is used instead of EF Core migrations because the original machine had
  no `dotnet ef` tool available to generate/test migrations. If you have a working SDK now,
  consider switching to real migrations (`dotnet ef migrations add Initial`) for cleaner
  schema evolution — not required, but cleaner going forward.
