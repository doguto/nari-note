using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Security;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class SignInServiceTest
{
    const string Password = "password123";

    readonly IJwtHelper jwtHelper = Substitute.For<IJwtHelper>();
    readonly SignInService service;
    readonly User user = new UserBuilder().WithName("taro").WithPassword(Password).Build();
    readonly IUserRepository userRepository = Substitute.For<IUserRepository>();

    public SignInServiceTest()
    {
        this.userRepository.FindByUsernameOrEmailAsync("taro").Returns(this.user);
        this.jwtHelper.GenerateToken(this.user).Returns("jwt-token");

        this.service = new SignInService(this.userRepository, this.jwtHelper);
    }

    [Fact]
    public async Task パスワードが正しければ認証トークンを発行する()
    {
        var (response, token) = await this.service.ExecuteAsync(
            new SignInRequest { UsernameOrEmail = "taro", Password = Password }
        );

        Assert.Equal(this.user.Id, response.UserId);
        Assert.Equal("jwt-token", token);
    }

    [Fact]
    public async Task パスワードが誤っていればトークンを発行しない()
    {
        var request = new SignInRequest { UsernameOrEmail = "taro", Password = "wrong-password" };

        await Assert.ThrowsAsync<ArgumentException>(() => this.service.ExecuteAsync(request));

        this.jwtHelper.DidNotReceiveWithAnyArgs().GenerateToken(null!);
    }

    [Fact]
    public async Task ユーザーが存在しない場合もパスワード誤りと同じエラーにする()
    {
        // ユーザーの存在有無をエラーメッセージから判別できないようにするため
        var wrongPassword = await Assert.ThrowsAsync<ArgumentException>(
            () => this.service.ExecuteAsync(
                new SignInRequest { UsernameOrEmail = "taro", Password = "wrong-password" }
            )
        );
        var unknownUser = await Assert.ThrowsAsync<ArgumentException>(
            () => this.service.ExecuteAsync(
                new SignInRequest { UsernameOrEmail = "unknown", Password = Password }
            )
        );

        Assert.Equal(wrongPassword.Message, unknownUser.Message);
        this.jwtHelper.DidNotReceiveWithAnyArgs().GenerateToken(null!);
    }
}
