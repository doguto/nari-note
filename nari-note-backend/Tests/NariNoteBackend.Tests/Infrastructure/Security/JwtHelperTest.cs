using Microsoft.Extensions.Configuration;
using NariNoteBackend.Infrastructure.Security;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;

namespace NariNoteBackend.Tests.Infrastructure.Security;

public class JwtHelperTest
{
    readonly JwtHelper jwtHelper;
    readonly TestTimeProvider timeProvider = new();

    public JwtHelperTest()
    {
        this.jwtHelper = new JwtHelper(CreateConfiguration("test-secret-key-that-is-long-enough-for-hs256"), this.timeProvider);
    }

    static IConfiguration CreateConfiguration(string secret)
    {
        return new ConfigurationBuilder()
               .AddInMemoryCollection(new Dictionary<string, string?>
               {
                   ["Jwt:Secret"] = secret,
                   ["Jwt:Issuer"] = "issuer",
                   ["Jwt:Audience"] = "audience",
                   ["Jwt:ExpirationInHours"] = "24"
               })
               .Build();
    }

    [Fact]
    public void 発行したトークンからユーザーIDと名前とSecurityStampを取り出せる()
    {
        var user = new UserBuilder().WithName("taro").Build();
        user.RotateSecurityStamp();

        var claims = this.jwtHelper.ValidateToken(this.jwtHelper.GenerateToken(user));

        Assert.NotNull(claims);
        Assert.Equal(user.Id, claims.UserId);
        Assert.Equal("taro", claims.UserName);
        Assert.Equal(user.SecurityStamp, claims.SecurityStamp);
    }

    [Fact]
    public void SecurityStampが無いユーザーのトークンではSecurityStampはnullになる()
    {
        var user = new UserBuilder().Build();

        var claims = this.jwtHelper.ValidateToken(this.jwtHelper.GenerateToken(user));

        Assert.NotNull(claims);
        Assert.Null(claims.SecurityStamp);
    }

    [Fact]
    public void 有効期限を過ぎたトークンは無効になる()
    {
        var token = this.jwtHelper.GenerateToken(new UserBuilder().Build());

        this.timeProvider.Advance(TimeSpan.FromHours(24));
        Assert.NotNull(this.jwtHelper.ValidateToken(token));

        this.timeProvider.Advance(TimeSpan.FromTicks(1));
        Assert.Null(this.jwtHelper.ValidateToken(token));
    }

    [Fact]
    public void 別の鍵で署名されたトークンは無効になる()
    {
        var otherHelper = new JwtHelper(CreateConfiguration("another-secret-key-that-is-long-enough-for-hs256"), this.timeProvider);
        var token = otherHelper.GenerateToken(new UserBuilder().Build());

        Assert.Null(this.jwtHelper.ValidateToken(token));
    }

    [Fact]
    public void トークンの形式でない文字列は無効になる()
    {
        Assert.Null(this.jwtHelper.ValidateToken("not-a-token"));
    }
}
