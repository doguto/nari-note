using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace NariNoteBackend.Tests.Application.Service;

public class ToggleLikeServiceTest
{
    readonly Article article = new ArticleBuilder(new UserBuilder().Build()).Build();
    readonly IArticleRepository articleRepository = Substitute.For<IArticleRepository>();
    readonly ILikeRepository likeRepository = Substitute.For<ILikeRepository>();
    readonly ToggleLikeService service;
    readonly TestTimeProvider timeProvider = new();
    readonly User user = new UserBuilder().Build();

    public ToggleLikeServiceTest()
    {
        this.service = new ToggleLikeService(this.likeRepository, this.articleRepository, this.timeProvider);
        this.articleRepository.FindForceByIdAsync(this.article.Id).Returns(this.article);
    }

    [Fact]
    public async Task 未いいねならいいねする()
    {
        this.likeRepository.CountByArticleAsync(this.article.Id).Returns(3);

        var response = await this.service.ExecuteAsync(
            this.user.Id,
            new ToggleLikeRequest { ArticleId = this.article.Id }
        );

        Assert.True(response.IsLiked);
        Assert.Equal(3, response.CurrentLikeCount);
        await this.likeRepository.Received(1).CreateAsync(
            Arg.Is<Like>(l => l.UserId == this.user.Id && l.ArticleId == this.article.Id)
        );
    }

    [Fact]
    public async Task いいね済みならいいねを解除する()
    {
        var existing = TestEntity.Like(this.user, this.article);
        existing.Id = LikeId.From(10);
        this.likeRepository.FindByUserAndArticleAsync(this.user.Id, this.article.Id).Returns(existing);
        this.likeRepository.CountByArticleAsync(this.article.Id).Returns(2);

        var response = await this.service.ExecuteAsync(
            this.user.Id,
            new ToggleLikeRequest { ArticleId = this.article.Id }
        );

        Assert.False(response.IsLiked);
        Assert.Equal(2, response.CurrentLikeCount);
        await this.likeRepository.Received(1).DeleteAsync(existing.Id);
        await this.likeRepository.DidNotReceive().CreateAsync(Arg.Any<Like>());
    }

    [Fact]
    public async Task 存在しない記事にはいいねしない()
    {
        var articleId = ArticleId.From(Guid.CreateVersion7());
        this.articleRepository.FindForceByIdAsync(articleId).ThrowsAsync(new KeyNotFoundException());

        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.user.Id, new ToggleLikeRequest { ArticleId = articleId })
        );

        await this.likeRepository.DidNotReceive().CreateAsync(Arg.Any<Like>());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task 未公開の記事には作者以外はいいねできない(bool isDraft)
    {
        var unpublished = BuildUnpublishedArticle(new UserBuilder().Build(), isDraft);
        this.articleRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.user.Id, new ToggleLikeRequest { ArticleId = unpublished.Id })
        );

        await this.likeRepository.DidNotReceive().CreateAsync(Arg.Any<Like>());
    }

    [Fact]
    public async Task 未公開の記事にも作者本人はいいねできる()
    {
        var unpublished = BuildUnpublishedArticle(this.user, true);
        this.articleRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        var response = await this.service.ExecuteAsync(this.user.Id, new ToggleLikeRequest { ArticleId = unpublished.Id });

        Assert.True(response.IsLiked);
        await this.likeRepository.Received(1).CreateAsync(Arg.Is<Like>(l => l.ArticleId == unpublished.Id));
    }

    [Fact]
    public async Task 未公開になった記事でもいいね済みなら解除できる()
    {
        var unpublished = BuildUnpublishedArticle(new UserBuilder().Build(), true);
        var existing = TestEntity.Like(this.user, unpublished);
        existing.Id = LikeId.From(11);
        this.likeRepository.FindByUserAndArticleAsync(this.user.Id, unpublished.Id).Returns(existing);
        this.articleRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        var response = await this.service.ExecuteAsync(this.user.Id, new ToggleLikeRequest { ArticleId = unpublished.Id });

        Assert.False(response.IsLiked);
        await this.likeRepository.Received(1).DeleteAsync(existing.Id);
    }

    static Article BuildUnpublishedArticle(User author, bool isDraft)
    {
        var builder = new ArticleBuilder(author);
        return isDraft
            ? builder.Draft().Build()
            : builder.PublishedAt(TestTimeProvider.DefaultUtcNow.AddHours(1)).Build();
    }
}
