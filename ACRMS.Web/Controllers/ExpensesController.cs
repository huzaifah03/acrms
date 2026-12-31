using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using ACRMS.Web.Data;
using ACRMS.Web.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ACRMS.Web.Controllers;

[ApiController]
[Route("api/expenses")]
[Authorize]
public class ExpensesController : ControllerBase
{
    private readonly AppDbContext _db;
    public ExpensesController(AppDbContext db) => _db = db;

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public record ExpenseDto(
        [Required] int CustomerId,
        [Required, MaxLength(150)] string Title,
        [Required, MaxLength(30)] string Category,
        [Range(0.01, double.MaxValue)] decimal Amount,
        [Required] DateOnly Date
    );

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Expense>>> GetAll(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] int? customerId,
        [FromQuery] string? startDate,
        [FromQuery] string? endDate)
    {
        var query = _db.Expenses
            .Include(e => e.Customer)
            .Where(e => e.Customer!.UserId == CurrentUserId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.ToLower();
            query = query.Where(e => e.Title.ToLower().Contains(term));
        }
        if (!string.IsNullOrWhiteSpace(category) && category != "All")
            query = query.Where(e => e.Category == category);
        if (customerId.HasValue)
            query = query.Where(e => e.CustomerId == customerId.Value);
        if (DateOnly.TryParse(startDate, out var sd))
            query = query.Where(e => e.Date >= sd);
        if (DateOnly.TryParse(endDate, out var ed))
            query = query.Where(e => e.Date <= ed);

        var expenses = await query.OrderByDescending(e => e.Date).ToListAsync();
        return Ok(expenses);
    }

    [HttpPost]
    public async Task<ActionResult<Expense>> Create(ExpenseDto dto)
    {
        var owns = await _db.Customers.AnyAsync(c => c.Id == dto.CustomerId && c.UserId == CurrentUserId);
        if (!owns) return BadRequest(new { error = "Select a valid customer." });

        var expense = new Expense
        {
            CustomerId = dto.CustomerId,
            Title = dto.Title,
            Category = dto.Category,
            Amount = dto.Amount,
            Date = dto.Date
        };
        _db.Expenses.Add(expense);
        await _db.SaveChangesAsync();
        return Ok(expense);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, ExpenseDto dto)
    {
        var expense = await _db.Expenses
            .Include(e => e.Customer)
            .FirstOrDefaultAsync(e => e.Id == id && e.Customer!.UserId == CurrentUserId);
        if (expense is null) return NotFound();

        var owns = await _db.Customers.AnyAsync(c => c.Id == dto.CustomerId && c.UserId == CurrentUserId);
        if (!owns) return BadRequest(new { error = "Select a valid customer." });

        expense.CustomerId = dto.CustomerId;
        expense.Title = dto.Title;
        expense.Category = dto.Category;
        expense.Amount = dto.Amount;
        expense.Date = dto.Date;
        await _db.SaveChangesAsync();
        return Ok(expense);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var expense = await _db.Expenses
            .Include(e => e.Customer)
            .FirstOrDefaultAsync(e => e.Id == id && e.Customer!.UserId == CurrentUserId);
        if (expense is null) return NotFound();

        _db.Expenses.Remove(expense);
        await _db.SaveChangesAsync();
        return Ok();
    }
}
