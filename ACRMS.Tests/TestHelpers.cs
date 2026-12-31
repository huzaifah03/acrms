using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ACRMS.Tests;

public static class TestHelpers
{
    /// <summary>Attaches a fake authenticated HttpContext.User carrying the given user id,
    /// mirroring the ClaimTypes.NameIdentifier claim AccountController sets at sign-in.</summary>
    public static void SetUser(ControllerBase controller, int userId)
    {
        var identity = new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, userId.ToString())
        }, "TestAuth");

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(identity)
            }
        };
    }
}
