using ACRMS.Web.Controllers;
using ACRMS.Web.Models;
using Microsoft.AspNetCore.Mvc;

namespace ACRMS.Tests;

public class ExpensesControllerTests : IClassFixture<SqliteFixture>
{
    private readonly SqliteFixture _fixture;

    public ExpensesControllerTests(SqliteFixture fixture) => _fixture = fixture;

    private ExpensesController MakeController(int userId)
    {
        var controller = new ExpensesController(_fixture.CreateContext());
        TestHelpers.SetUser(controller, userId);
        return controller;
    }

    private async Task<(User user, Customer customer)> SeedUserWithCustomer(string tag)
    {
        using var db = _fixture.CreateContext();
        var user = new User { Username = $"{tag}-{Guid.NewGuid()}", PasswordHash = "x" };
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var customer = new Customer { UserId = user.Id, Name = $"{tag} Customer", Email = $"{tag}@c.com", Contact = "1" };
        db.Customers.Add(customer);
        await db.SaveChangesAsync();

        return (user, customer);
    }

    [Fact]
    public async Task Create_WithCustomerNotOwnedByCaller_ReturnsBadRequest()
    {
        var (_, otherUsersCustomer) = await SeedUserWithCustomer("other");
        var (attacker, _) = await SeedUserWithCustomer("attacker");

        var controller = MakeController(attacker.Id);
        var dto = new ExpensesController.ExpenseDto(
            otherUsersCustomer.Id, "Stolen Expense", "Food", 10, DateOnly.FromDateTime(DateTime.Today));

        var result = await controller.Create(dto);

        Assert.IsType<BadRequestObjectResult>(result.Result);
    }

    [Fact]
    public async Task Create_ThenGetAll_FiltersByCategoryAndSearch()
    {
        var (user, customer) = await SeedUserWithCustomer("filter");
        var controller = MakeController(user.Id);

        await controller.Create(new ExpensesController.ExpenseDto(
            customer.Id, "Grocery Shopping", "Food", 2500, new DateOnly(2026, 1, 10)));
        await controller.Create(new ExpensesController.ExpenseDto(
            customer.Id, "Bus Fare", "Transport", 150, new DateOnly(2026, 1, 15)));

        var categoryFiltered = await controller.GetAll(search: null, category: "Food", customerId: null, startDate: null, endDate: null);
        var categoryOk = Assert.IsType<OkObjectResult>(categoryFiltered.Result);
        var categoryList = Assert.IsAssignableFrom<IEnumerable<Expense>>(categoryOk.Value);
        Assert.Single(categoryList);
        Assert.Equal("Grocery Shopping", categoryList.First().Title);

        var searchFiltered = await controller.GetAll(search: "bus", category: null, customerId: null, startDate: null, endDate: null);
        var searchOk = Assert.IsType<OkObjectResult>(searchFiltered.Result);
        var searchList = Assert.IsAssignableFrom<IEnumerable<Expense>>(searchOk.Value);
        Assert.Single(searchList);
        Assert.Equal("Bus Fare", searchList.First().Title);

        var dateFiltered = await controller.GetAll(search: null, category: null, customerId: null, startDate: "2026-01-12", endDate: "2026-01-20");
        var dateOk = Assert.IsType<OkObjectResult>(dateFiltered.Result);
        var dateList = Assert.IsAssignableFrom<IEnumerable<Expense>>(dateOk.Value);
        Assert.Single(dateList);
        Assert.Equal("Bus Fare", dateList.First().Title);
    }

    [Fact]
    public async Task GetAll_NeverReturnsAnotherUsersExpenses()
    {
        var (userA, customerA) = await SeedUserWithCustomer("isoA");
        var (userB, customerB) = await SeedUserWithCustomer("isoB");

        var controllerA = MakeController(userA.Id);
        await controllerA.Create(new ExpensesController.ExpenseDto(
            customerA.Id, "A's Expense", "Food", 500, DateOnly.FromDateTime(DateTime.Today)));

        var controllerB = MakeController(userB.Id);
        await controllerB.Create(new ExpensesController.ExpenseDto(
            customerB.Id, "B's Expense", "Food", 999, DateOnly.FromDateTime(DateTime.Today)));

        var result = await controllerB.GetAll(search: null, category: null, customerId: null, startDate: null, endDate: null);
        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var list = Assert.IsAssignableFrom<IEnumerable<Expense>>(ok.Value);

        Assert.All(list, e => Assert.Equal("B's Expense", e.Title));
    }

    [Fact]
    public async Task Delete_OnAnotherUsersExpense_ReturnsNotFound()
    {
        var (owner, customer) = await SeedUserWithCustomer("delOwner");
        var (attacker, _) = await SeedUserWithCustomer("delAttacker");

        var ownerController = MakeController(owner.Id);
        var created = await ownerController.Create(new ExpensesController.ExpenseDto(
            customer.Id, "Protected", "Food", 42, DateOnly.FromDateTime(DateTime.Today)));
        var expense = Assert.IsType<Expense>(Assert.IsType<OkObjectResult>(created.Result).Value);

        var attackerController = MakeController(attacker.Id);
        var result = await attackerController.Delete(expense.Id);

        Assert.IsType<NotFoundResult>(result);
    }
}
