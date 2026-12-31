using ACRMS.Web.Controllers;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace ACRMS.Tests;

public class AccountControllerTests : IClassFixture<SqliteFixture>
{
    private readonly SqliteFixture _fixture;

    public AccountControllerTests(SqliteFixture fixture) => _fixture = fixture;

    /// <summary>
    /// SignInAsync/SignOutAsync are extension methods over IAuthenticationService resolved from
    /// HttpContext.RequestServices, so a real DefaultHttpContext needs that service mocked out —
    /// these tests aren't exercising the cookie-writing itself, just the controller's own logic.
    /// </summary>
    private static AccountController MakeController(ACRMS.Web.Data.AppDbContext db)
    {
        var authServiceMock = new Mock<IAuthenticationService>();
        authServiceMock
            .Setup(s => s.SignInAsync(It.IsAny<HttpContext>(), It.IsAny<string?>(), It.IsAny<System.Security.Claims.ClaimsPrincipal>(), It.IsAny<AuthenticationProperties?>()))
            .Returns(Task.CompletedTask);
        authServiceMock
            .Setup(s => s.SignOutAsync(It.IsAny<HttpContext>(), It.IsAny<string?>(), It.IsAny<AuthenticationProperties?>()))
            .Returns(Task.CompletedTask);

        var services = new ServiceCollection();
        services.AddSingleton(authServiceMock.Object);

        var httpContext = new DefaultHttpContext
        {
            RequestServices = services.BuildServiceProvider()
        };

        return new AccountController(db)
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext }
        };
    }

    [Fact]
    public async Task Register_ThenLogin_Succeeds()
    {
        using var db = _fixture.CreateContext();
        var controller = MakeController(db);
        var username = $"regtest-{Guid.NewGuid()}";

        var registerResult = await controller.Register(new AccountController.CredentialsDto(username, "Passw0rd!"));
        Assert.IsType<OkObjectResult>(registerResult);

        var loginController = MakeController(db);
        var loginResult = await loginController.Login(new AccountController.CredentialsDto(username, "Passw0rd!"));
        Assert.IsType<OkObjectResult>(loginResult);
    }

    [Fact]
    public async Task Register_DuplicateUsername_ReturnsConflict()
    {
        using var db = _fixture.CreateContext();
        var username = $"dup-{Guid.NewGuid()}";

        await MakeController(db).Register(new AccountController.CredentialsDto(username, "Passw0rd!"));
        var result = await MakeController(db).Register(new AccountController.CredentialsDto(username, "Different1!"));

        Assert.IsType<ConflictObjectResult>(result);
    }

    [Fact]
    public async Task Login_WithWrongPassword_ReturnsUnauthorized()
    {
        using var db = _fixture.CreateContext();
        var username = $"wrongpass-{Guid.NewGuid()}";
        await MakeController(db).Register(new AccountController.CredentialsDto(username, "CorrectPass1!"));

        var result = await MakeController(db).Login(new AccountController.CredentialsDto(username, "WrongPass!"));

        Assert.IsType<UnauthorizedObjectResult>(result);
    }

    [Fact]
    public async Task Register_WithEmptyPassword_ReturnsBadRequest()
    {
        using var db = _fixture.CreateContext();

        var result = await MakeController(db).Register(new AccountController.CredentialsDto("someone", ""));

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task UpdateBudget_PersistsForThatUserOnly()
    {
        using var db = _fixture.CreateContext();
        var username = $"budget-{Guid.NewGuid()}";
        await MakeController(db).Register(new AccountController.CredentialsDto(username, "Passw0rd!"));

        var user = await db.Users.FirstAsync(u => u.Username == username);
        var controller = MakeController(db);
        TestHelpers.SetUser(controller, user.Id);

        var result = await controller.UpdateBudget(new AccountController.BudgetDto(75000));
        Assert.IsType<OkObjectResult>(result);

        using var verify = _fixture.CreateContext();
        var updated = await verify.Users.FindAsync(user.Id);
        Assert.Equal(75000, updated!.MaxBudget);
    }
}
