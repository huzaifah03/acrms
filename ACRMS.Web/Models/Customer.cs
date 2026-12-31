using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace ACRMS.Web.Models;

public class Customer
{
    public int Id { get; set; }

    public int UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Contact { get; set; } = string.Empty;

    [JsonIgnore]
    public ICollection<Expense> Expenses { get; set; } = new List<Expense>();
}
