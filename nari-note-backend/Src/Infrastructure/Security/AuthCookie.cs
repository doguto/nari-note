using NariNoteBackend.Domain.Security;

namespace NariNoteBackend.Infrastructure.Security;

public class AuthCookie
{
    public const string Name = "authToken";

    readonly IWebHostEnvironment environment;
    readonly IJwtHelper jwtHelper;

    public AuthCookie(IWebHostEnvironment environment, IJwtHelper jwtHelper)
    {
        this.environment = environment;
        this.jwtHelper = jwtHelper;
    }

    public void Append(HttpResponse response, string token)
    {
        var options = CreateOptions();
        options.MaxAge = TimeSpan.FromHours(this.jwtHelper.GetExpiration());
        response.Cookies.Append(Name, token, options);
    }

    // ブラウザは Path / Domain が発行時と一致する Cookie しか削除しないため、発行時と同じ属性で削除する
    public void Delete(HttpResponse response)
    {
        response.Cookies.Delete(Name, CreateOptions());
    }

    CookieOptions CreateOptions()
    {
        var isDevelopment = this.environment.IsDevelopment();
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = !isDevelopment,
            SameSite = isDevelopment ? SameSiteMode.Lax : SameSiteMode.Strict,
            Path = "/"
        };
    }
}
