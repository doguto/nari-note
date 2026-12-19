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
    readonly ILogger<JwtAuthenticationMiddleware> logger;
    readonly RequestDelegate next;

    public JwtAuthenticationMiddleware(RequestDelegate next, ILogger<JwtAuthenticationMiddleware> logger)
    {
        this.next = next;
        this.logger = logger;
    }

    public async Task InvokeAsync(
        HttpContext context,
        IJwtHelper jwtHelper,
        IUserRepository userRepository,
        TimeProvider timeProvider
    )
    {
        var endpoint = context.GetEndpoint();

        var authLevel = endpoint?.Metadata.GetMetadata<AuthAttribute>()?.Level ?? AuthLevel.Authenticated;
        var allowUnauthenticated = authLevel <= AuthLevel.Optional;

        var token = context.Request.Cookies["authToken"];

        if (token.IsNullOrEmpty())
        {
            if (allowUnauthenticated)
            {
                // 認証不要または任意認証の場合、認証なしで次のミドルウェアに進む
                await this.next(context);
                return;
            }

            context.Response.StatusCode = HttpStatusCode.Unauthorized.AsInt();
            await context.Response.WriteAsJsonAsync(new
            {
                error = new
                {
                    code = "UNAUTHORIZED",
                    message = "認証が必要です",
                    timestamp = timeProvider.UtcNow(),
                    path = context.Request.Path
                }
            });
            return;
        }

        // JWTトークンを検証
        var principal = jwtHelper.ValidateToken(token!);
        if (principal == null)
        {
            if (allowUnauthenticated)
            {
                // 認証不要または任意認証の場合、トークンが無効でも次のミドルウェアに進む
                await this.next(context);
                return;
            }

            context.Response.StatusCode = HttpStatusCode.Unauthorized.AsInt();
            await context.Response.WriteAsJsonAsync(new
            {
                error = new
                {
                    code = "UNAUTHORIZED",
                    message = "無効なトークンです",
                    timestamp = timeProvider.UtcNow(),
                    path = context.Request.Path
                }
            });
            return;
        }

        var userId = jwtHelper.GetUserIdFromToken(token!);
        var userName = jwtHelper.GetUserNameFromToken(token!);
        if (userId == null || userName == null)
        {
            if (allowUnauthenticated)
            {
                await this.next(context);
                return;
            }

            context.Response.StatusCode = HttpStatusCode.Unauthorized.AsInt();
            await context.Response.WriteAsJsonAsync(
                new
                {
                    error = new
                    {
                        code = "UNAUTHORIZED",
                        message = "ユーザー情報が見つかりません",
                        timestamp = timeProvider.UtcNow(),
                        path = context.Request.Path
                    }
                });
            return;
        }

        // 退会済みユーザーのトークンと、無効化された（SecurityStamp が一致しない）トークンは無効として扱う
        var user = await userRepository.FindByIdAsync(userId.Value);
        if (user == null || !IsSecurityStampValid(user, jwtHelper.GetSecurityStampFromToken(token!)))
        {
            context.Response.Cookies.Delete("authToken", new CookieOptions
            {
                Path = "/"
            });

            if (allowUnauthenticated)
            {
                await this.next(context);
                return;
            }

            context.Response.StatusCode = HttpStatusCode.Unauthorized.AsInt();
            await context.Response.WriteAsJsonAsync(
                new
                {
                    error = new
                    {
                        code = "UNAUTHORIZED",
                        message = user == null ? "ユーザーが存在しません" : "無効なトークンです",
                        timestamp = timeProvider.UtcNow(),
                        path = context.Request.Path
                    }
                });
            return;
        }

        // メール認証が必要なエンドポイントは、未認証ユーザーを拒否する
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

        context.Items["UserId"] = userId;
        context.Items["UserName"] = userName;
        context.Items["IsEmailVerified"] = user.IsEmailVerified;

        await this.next(context);
    }

    static bool IsSecurityStampValid(User user, string? tokenSecurityStamp)
    {
        return user.SecurityStamp == null || user.SecurityStamp == tokenSecurityStamp;
    }
}
