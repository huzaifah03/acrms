using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace ACRMS.Web.Models;

public class Expense
{
    public int Id { get; set; }

    [Required]
    public int CustomerId { get; set; }

    [JsonIgnore]
    public Customer? Customer { get; set; }

    [Required, MaxLength(150)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Category { get; set; } = string.Empty;

    [Range(0.01, double.MaxValue)]
    public decimal Amount { get; set; }

    [Required]
    public DateOnly Date { get; set; }
}
