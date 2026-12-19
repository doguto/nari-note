using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Security;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Infrastructure.Security;

public class JwtHelper : IJwtHelper
{
    const string SecurityStampClaimType = "security_stamp";

    readonly string audience;
    readonly int expirationInHours;
    readonly string issuer;
    readonly string secret;
    readonly TimeProvider timeProvider;

    public JwtHelper(IConfiguration configuration, TimeProvider timeProvider)
    {
        this.timeProvider = timeProvider;

        this.secret = configuration["Jwt:Secret"]
                 ?? throw new InvalidOperationException("JWT Secret is not configured");
        this.issuer = configuration["Jwt:Issuer"]
                 ?? throw new InvalidOperationException("JWT Issuer is not configured");
        this.audience = configuration["Jwt:Audience"]
                   ?? throw new InvalidOperationException("JWT Audience is not configured");
        this.expirationInHours = int.Parse(configuration["Jwt:ExpirationInHours"] ?? "24");
    }

    SymmetricSecurityKey SymmetricSecurityKey => new(Encoding.UTF8.GetBytes(this.secret));

    public int GetExpiration()
    {
        return this.expirationInHours;
    }

    public ClaimsPrincipal? ValidateToken(string token)
    {
        var tokenHandler = new JwtSecurityTokenHandler();
        // ClaimタイプをASP.NETが自動でマッピングしてしまうのを無効化
        tokenHandler.InboundClaimTypeMap.Clear();

        try
        {
            var principal = tokenHandler.ValidateToken(
                token,
                new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = SymmetricSecurityKey,
                    ValidateIssuer = true,
                    ValidIssuer = this.issuer,
                    ValidateAudience = true,
                    ValidAudience = this.audience,
                    ValidateLifetime = true,
                    // 発行時と同じ TimeProvider で有効期限を判定する
                    LifetimeValidator = IsWithinLifetime,
                    ClockSkew = TimeSpan.Zero
                },
                out _
            );

            return principal;
        }
        catch (SecurityTokenException)
        {
            return null;
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    public UserId? GetUserIdFromToken(string token)
    {
        var principal = ValidateToken(token);
        if (principal == null) return null;

        var userIdClaim = principal.FindFirst(JwtRegisteredClaimNames.Sub);
        if (userIdClaim == null) return null;

        if (Guid.TryParse(userIdClaim.Value, out var userIdValue)) return UserId.From(userIdValue);

        return null;
    }

    public string GenerateToken(User user)
    {
        var credentials = new SigningCredentials(SymmetricSecurityKey, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.Value.ToString()),
            new(JwtRegisteredClaimNames.Name, user.Name),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        if (user.SecurityStamp != null) claims.Add(new Claim(SecurityStampClaimType, user.SecurityStamp));

        var token = new JwtSecurityToken(
            this.issuer,
            this.audience,
            claims,
            expires: this.timeProvider.UtcNow().AddHours(this.expirationInHours),
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    public string? GetSecurityStampFromToken(string token)
    {
        var principal = ValidateToken(token);
        return principal?.FindFirst(SecurityStampClaimType)?.Value;
    }

    public string? GetUserNameFromToken(string token)
    {
        var principal = ValidateToken(token);
        if (principal == null) return null;

        var userNameClaim = principal.FindFirst(JwtRegisteredClaimNames.Name);
        if (userNameClaim == null) return null;

        return userNameClaim.Value;
    }

    bool IsWithinLifetime(
        DateTime? notBefore,
        DateTime? expires,
        SecurityToken securityToken,
        TokenValidationParameters validationParameters
    )
    {
        var now = this.timeProvider.UtcNow();
        if (!expires.HasValue) return false;
        if (notBefore.HasValue && notBefore.Value > now) return false;

        return expires.Value >= now;
    }
}
