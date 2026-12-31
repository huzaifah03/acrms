using ACRMS.Web.Controllers;
using ACRMS.Web.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ACRMS.Tests;

public class CustomersControllerTests : IClassFixture<SqliteFixture>
{
    private readonly SqliteFixture _fixture;

    public CustomersControllerTests(SqliteFixture fixture) => _fixture = fixture;

    private CustomersController MakeController(int userId)
    {
        var controller = new CustomersController(_fixture.CreateContext());
        TestHelpers.SetUser(controller, userId);
        return controller;
    }

    [Fact]
    public async Task Create_SetsOwnerToCurrentUser()
    {
        using var db = _fixture.CreateContext();
        var user = new User { Username = $"owner-{Guid.NewGuid()}", PasswordHash = "x" };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = MakeController(user.Id);
        var dto = new CustomersController.CustomerDto("Ayesha Khan", "ayesha@example.com", "0300-0000000");

        var result = await controller.Create(dto);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var created = Assert.IsType<Customer>(ok.Value);
        Assert.Equal(user.Id, created.UserId);
        Assert.Equal("Ayesha Khan", created.Name);
    }

    [Fact]
    public async Task GetAll_OnlyReturnsCurrentUsersCustomers()
    {
        using var db = _fixture.CreateContext();
        var userA = new User { Username = $"a-{Guid.NewGuid()}", PasswordHash = "x" };
        var userB = new User { Username = $"b-{Guid.NewGuid()}", PasswordHash = "x" };
        db.Users.AddRange(userA, userB);
        await db.SaveChangesAsync();

        db.Customers.AddRange(
            new Customer { UserId = userA.Id, Name = "A's Customer", Email = "a@c.com", Contact = "1" },
            new Customer { UserId = userB.Id, Name = "B's Customer", Email = "b@c.com", Contact = "2" });
        await db.SaveChangesAsync();

        var controller = MakeController(userA.Id);
        var result = await controller.GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var list = Assert.IsAssignableFrom<IEnumerable<Customer>>(ok.Value);
        var single = Assert.Single(list);
        Assert.Equal("A's Customer", single.Name);
    }

    [Fact]
    public async Task Update_OnAnotherUsersCustomer_ReturnsNotFound()
    {
        using var db = _fixture.CreateContext();
        var owner = new User { Username = $"owner2-{Guid.NewGuid()}", PasswordHash = "x" };
        var attacker = new User { Username = $"attacker-{Guid.NewGuid()}", PasswordHash = "x" };
        db.Users.AddRange(owner, attacker);
        await db.SaveChangesAsync();

        var customer = new Customer { UserId = owner.Id, Name = "Original", Email = "o@c.com", Contact = "1" };
        db.Customers.Add(customer);
        await db.SaveChangesAsync();

        var controller = MakeController(attacker.Id);
        var dto = new CustomersController.CustomerDto("Hijacked", "hack@c.com", "9");

        var result = await controller.Update(customer.Id, dto);

        Assert.IsType<NotFoundResult>(result);

        using var verify = _fixture.CreateContext();
        var unchanged = await verify.Customers.FindAsync(customer.Id);
        Assert.Equal("Original", unchanged!.Name);
    }

    [Fact]
    public async Task Delete_CascadesToLinkedExpenses()
    {
        using var db = _fixture.CreateContext();
        var user = new User { Username = $"cascade-{Guid.NewGuid()}", PasswordHash = "x" };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var customer = new Customer { UserId = user.Id, Name = "Temp", Email = "t@c.com", Contact = "1" };
        db.Customers.Add(customer);
        await db.SaveChangesAsync();

        db.Expenses.Add(new Expense
        {
            CustomerId = customer.Id,
            Title = "Groceries",
            Category = "Food",
            Amount = 100,
            Date = DateOnly.FromDateTime(DateTime.Today)
        });
        await db.SaveChangesAsync();

        var controller = MakeController(user.Id);
        var result = await controller.Delete(customer.Id);

        Assert.IsType<OkResult>(result);

        using var verify = _fixture.CreateContext();
        Assert.Null(await verify.Customers.FindAsync(customer.Id));
        Assert.False(await verify.Expenses.AnyAsync(e => e.CustomerId == customer.Id));
    }
}
