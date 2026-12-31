using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using ACRMS.Web.Data;
using ACRMS.Web.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ACRMS.Web.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
public class CustomersController : ControllerBase
{
    private readonly AppDbContext _db;
    public CustomersController(AppDbContext db) => _db = db;

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public record CustomerDto(
        [Required, MaxLength(100)] string Name,
        [Required, EmailAddress, MaxLength(150)] string Email,
        [Required, MaxLength(30)] string Contact
    );

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Customer>>> GetAll()
    {
        var customers = await _db.Customers
            .Where(c => c.UserId == CurrentUserId)
            .OrderBy(c => c.Name)
            .ToListAsync();
        return Ok(customers);
    }

    [HttpPost]
    public async Task<ActionResult<Customer>> Create(CustomerDto dto)
    {
        var customer = new Customer
        {
            UserId = CurrentUserId,
            Name = dto.Name,
            Email = dto.Email,
            Contact = dto.Contact
        };
        _db.Customers.Add(customer);
        await _db.SaveChangesAsync();
        return Ok(customer);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, CustomerDto dto)
    {
        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == id && c.UserId == CurrentUserId);
        if (customer is null) return NotFound();

        customer.Name = dto.Name;
        customer.Email = dto.Email;
        customer.Contact = dto.Contact;
        await _db.SaveChangesAsync();
        return Ok(customer);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == id && c.UserId == CurrentUserId);
        if (customer is null) return NotFound();

        _db.Customers.Remove(customer); // cascades to Expenses via the FK configuration in AppDbContext
        await _db.SaveChangesAsync();
        return Ok();
    }
}
