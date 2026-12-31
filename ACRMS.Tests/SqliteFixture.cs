using ACRMS.Web.Data;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace ACRMS.Tests;

/// <summary>
/// A real (not EF InMemory) SQLite connection kept open for the lifetime of a test class,
/// so that foreign-key ON DELETE CASCADE behaves exactly as it does against acrms.db.
/// </summary>
public class SqliteFixture : IDisposable
{
    private readonly SqliteConnection _connection;
    public DbContextOptions<AppDbContext> Options { get; }

    public SqliteFixture()
    {
        _connection = new SqliteConnection("Data Source=:memory:");
        _connection.Open();

        Options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .Options;

        using var db = new AppDbContext(Options);
        db.Database.EnsureCreated();
    }

    public AppDbContext CreateContext() => new(Options);

    public void Dispose() => _connection.Dispose();
}
