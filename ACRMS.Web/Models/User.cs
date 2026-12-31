using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace ACRMS.Web.Models;

public class User
{
    public int Id { get; set; }

    [Required, MaxLength(50)]
    public string Username { get; set; } = string.Empty;

    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    [JsonIgnore]
    public ICollection<Customer> Customers { get; set; } = new List<Customer>();
}
