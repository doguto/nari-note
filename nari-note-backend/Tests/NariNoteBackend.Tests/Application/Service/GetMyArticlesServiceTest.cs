using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Tests.Support;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class GetMyArticlesServiceTest
{
    readonly IArticleRepository articleRepository = Substitute.For<IArticleRepository>();
    readonly GetMyArticlesService service;

    public GetMyArticlesServiceTest()
    {
        this.service = new GetMyArticlesService(this.articleRepository);
    }

    [Fact]
    public async Task 自分の記事を下書きも含めて返す()
    {
        var authorId = UserId.From(Guid.CreateVersion7());
        var published = new ArticleSummary
        {
            Id = ArticleId.From(Guid.CreateVersion7()),
            Title = "公開記事",
            AuthorId = authorId,
            AuthorName = "author",
            AuthorProfileImage = "https://images.test/icon",
            TagNames = ["振り飛車"],
            LikeCount = 1,
            PublishedAt = TestTimeProvider.DefaultUtcNow,
            UpdatedAt = TestTimeProvider.DefaultUtcNow
        };
        var draft = new ArticleSummary
        {
            Id = ArticleId.From(Guid.CreateVersion7()),
            Title = "下書き",
            AuthorId = authorId,
            AuthorName = "author",
            UpdatedAt = TestTimeProvider.DefaultUtcNow
        };
        this.articleRepository.FindSummariesByAuthorAsync(authorId).Returns(new List<ArticleSummary> { published, draft });

        var response = await this.service.ExecuteAsync(authorId);

        Assert.Equal(["公開記事", "下書き"], response.Articles.Select(a => a.Title));
        Assert.Equal([true, false], response.Articles.Select(a => a.IsPublished));
        var dto = response.Articles[0];
        Assert.Equal(published.Id, dto.Id);
        Assert.Equal(authorId, dto.AuthorId);
        Assert.Equal("author", dto.AuthorName);
        Assert.Equal("https://images.test/icon", dto.UserIconImageUrl);
        Assert.Equal(["振り飛車"], dto.Tags);
        Assert.Equal(1, dto.LikeCount);
        Assert.Equal(published.PublishedAt, dto.PublishedAt);
        Assert.Equal(published.UpdatedAt, dto.UpdatedAt);
    }
}
