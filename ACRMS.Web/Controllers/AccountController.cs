using ACRMS.Web.Data;
using ACRMS.Web.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;

namespace ACRMS.Web.Controllers;

[ApiController]
[Route("api/account")]
public class AccountController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly PasswordHasher<User> _hasher = new();

    public AccountController(AppDbContext db)
    {
        _db = db;
    }

    public record CredentialsDto(string Username, string Password);
    public record BudgetDto([Range(0, double.MaxValue)] decimal MaxBudget);

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpPost("register")]
    public async Task<IActionResult> Register(CredentialsDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Username) || string.IsNullOrWhiteSpace(dto.Password))
            return BadRequest(new { error = "Username and password are required." });

        var exists = await _db.Users.AnyAsync(u => u.Username == dto.Username);
        if (exists)
            return Conflict(new { error = "That username is already taken." });

        var user = new User { Username = dto.Username };
        user.PasswordHash = _hasher.HashPassword(user, dto.Password);

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        await SignInUser(user);
        return Ok(new { username = user.Username, maxBudget = user.MaxBudget });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(CredentialsDto dto)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Username == dto.Username);
        if (user is null)
            return Unauthorized(new { error = "Invalid username or password." });

        var result = _hasher.VerifyHashedPassword(user, user.PasswordHash, dto.Password);
        if (result == PasswordVerificationResult.Failed)
            return Unauthorized(new { error = "Invalid username or password." });

        await SignInUser(user);
        return Ok(new { username = user.Username, maxBudget = user.MaxBudget });
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return Ok();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me()
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        if (user is null) return Unauthorized();
        return Ok(new { username = user.Username, maxBudget = user.MaxBudget });
    }

    [HttpPut("budget")]
    [Authorize]
    public async Task<IActionResult> UpdateBudget(BudgetDto dto)
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        if (user is null) return Unauthorized();

        user.MaxBudget = dto.MaxBudget;
        await _db.SaveChangesAsync();
        return Ok(new { maxBudget = user.MaxBudget });
    }

    private async Task SignInUser(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.Name, user.Username),
            new(ClaimTypes.NameIdentifier, user.Id.ToString())
        };
        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        var principal = new ClaimsPrincipal(identity);
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, principal);
    }
}
