using System.Net;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Security;
using NariNoteBackend.Extension;
using NariNoteBackend.Filter;

namespace NariNoteBackend.Middleware;

public class JwtAuthenticationMiddleware
{
    readonly RequestDelegate next;

    public JwtAuthenticationMiddleware(RequestDelegate next)
    {
        this.next = next;
    }

    public async Task InvokeAsync(
        HttpContext context,
        IJwtHelper jwtHelper,
        IUserRepository userRepository,
        TimeProvider timeProvider
    )
    {
        var authLevel = context.GetEndpoint()?.Metadata.GetMetadata<AuthAttribute>()?.Level ?? AuthLevel.Authenticated;
        var allowUnauthenticated = authLevel <= AuthLevel.Optional;

        // 認証不要または任意認証のエンドポイントは、トークンが無い・無効でも未認証として通す
        async Task RejectAsync(string message)
        {
            if (allowUnauthenticated)
            {
                await this.next(context);
                return;
            }

            context.Response.StatusCode = HttpStatusCode.Unauthorized.AsInt();
            await context.Response.WriteAsJsonAsync(new
            {
                error = new
                {
                    code = "UNAUTHORIZED",
                    message,
                    timestamp = timeProvider.UtcNow(),
                    path = context.Request.Path
                }
            });
        }

        var token = context.Request.Cookies["authToken"];
        if (token.IsNullOrEmpty())
        {
            await RejectAsync("認証が必要です");
            return;
        }

        var claims = jwtHelper.ValidateToken(token!);
        if (claims == null)
        {
            await RejectAsync("無効なトークンです");
            return;
        }

        // 退会済みユーザーのトークンと、無効化された（SecurityStamp が一致しない）トークンは無効として扱う
        var user = await userRepository.FindForAuthenticationAsync(claims.UserId);
        if (user == null || !IsSecurityStampValid(user, claims.SecurityStamp))
        {
            context.Response.Cookies.Delete("authToken", new CookieOptions
            {
                Path = "/"
            });
            await RejectAsync(user == null ? "ユーザーが存在しません" : "無効なトークンです");
            return;
        }

        if (authLevel >= AuthLevel.VerifiedEmail && !user.IsEmailVerified)
        {
            context.Response.StatusCode = HttpStatusCode.Forbidden.AsInt();
            await context.Response.WriteAsJsonAsync(new ErrorResponse
            {
                StatusCode = HttpStatusCode.Forbidden.AsInt(),
                Message = "メールアドレスの認証が完了していません。確認メールのリンクから認証を完了してください。",
                TimeStamp = timeProvider.UtcNow(),
                Code = ErrorCode.EmailNotVerified
            });
            return;
        }

        context.Items["UserId"] = claims.UserId;
        context.Items["UserName"] = claims.UserName;
        context.Items["IsEmailVerified"] = user.IsEmailVerified;

        await this.next(context);
    }

    static bool IsSecurityStampValid(User user, string? tokenSecurityStamp)
    {
        return user.SecurityStamp == null || user.SecurityStamp == tokenSecurityStamp;
    }
}
