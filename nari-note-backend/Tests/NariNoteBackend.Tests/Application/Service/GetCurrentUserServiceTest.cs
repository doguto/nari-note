using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class GetCurrentUserServiceTest
{
    readonly IImageStorageGateway imageStorageGateway = Substitute.For<IImageStorageGateway>();
    readonly GetCurrentUserService service;

    public GetCurrentUserServiceTest()
    {
        this.service = new GetCurrentUserService(this.imageStorageGateway);
    }

    [Fact]
    public async Task 認証済みならユーザー情報とアイコンのURLを返す()
    {
        var user = new UserBuilder().WithName("taro").Build();
        this.imageStorageGateway.GetUserIconUrl(user.Id.Value.ToString()).Returns("https://images.test/taro");

        var response = await this.service.ExecuteAsync(new GetCurrentUserRequest(), user.Id, "taro", true);

        Assert.Equal(user.Id, response.UserId);
        Assert.Equal("taro", response.UserName);
        Assert.Equal("https://images.test/taro", response.UserIconImageUrl);
        Assert.True(response.IsEmailVerified);
    }

    [Fact]
    public async Task メール未認証なら未認証として返す()
    {
        var user = new UserBuilder().EmailUnverified().Build();

        var response = await this.service.ExecuteAsync(new GetCurrentUserRequest(), user.Id, user.Name, false);

        Assert.Equal(user.Id, response.UserId);
        Assert.False(response.IsEmailVerified);
    }

    [Fact]
    public async Task 未認証なら空の情報を返す()
    {
        var response = await this.service.ExecuteAsync(new GetCurrentUserRequest(), null, null, false);

        Assert.Null(response.UserId);
        Assert.False(response.IsEmailVerified);
        Assert.Null(response.UserName);
        Assert.Null(response.UserIconImageUrl);
        this.imageStorageGateway.DidNotReceive().GetUserIconUrl(Arg.Any<string>());
    }
}
