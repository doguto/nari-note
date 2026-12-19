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

public class CreateCommentServiceTest
{
    readonly IArticleRepository articleRepository = Substitute.For<IArticleRepository>();
    readonly ICommentRepository commentRepository = Substitute.For<ICommentRepository>();
    readonly CreateCommentService service;
    readonly TestTimeProvider timeProvider = new();
    readonly User user = new UserBuilder().Build();

    public CreateCommentServiceTest()
    {
        this.service = new CreateCommentService(this.commentRepository, this.articleRepository, this.timeProvider);
    }

    [Fact]
    public async Task 記事にコメントを作成する()
    {
        var article = new ArticleBuilder(new UserBuilder().Build()).Build();
        this.articleRepository.FindForceByIdAsync(article.Id).Returns(article);
        this.commentRepository
            .CreateAsync(Arg.Any<Comment>())
            .Returns(call =>
            {
                var comment = call.Arg<Comment>();
                comment.Id = CommentId.From(7);
                comment.CreatedAt = TestTimeProvider.DefaultUtcNow;
                return comment;
            });

        var response = await this.service.ExecuteAsync(
            this.user.Id,
            new CreateCommentRequest { ArticleId = article.Id, Message = "勉強になりました" }
        );

        Assert.Equal(CommentId.From(7), response.Id);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, response.CreatedAt);
        await this.commentRepository.Received(1).CreateAsync(
            Arg.Is<Comment>(c =>
                c.UserId == this.user.Id && c.ArticleId == article.Id && c.Message == "勉強になりました"
            )
        );
    }

    [Fact]
    public async Task 存在しない記事にはコメントを作成しない()
    {
        var articleId = ArticleId.From(Guid.CreateVersion7());
        this.articleRepository.FindForceByIdAsync(articleId).ThrowsAsync(new KeyNotFoundException());
        var request = new CreateCommentRequest { ArticleId = articleId, Message = "コメント" };

        await Assert.ThrowsAsync<KeyNotFoundException>(() => this.service.ExecuteAsync(this.user.Id, request));

        await this.commentRepository.DidNotReceive().CreateAsync(Arg.Any<Comment>());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task 未公開の記事には作者以外はコメントできない(bool isDraft)
    {
        var article = BuildUnpublishedArticle(new UserBuilder().Build(), isDraft);
        this.articleRepository.FindForceByIdAsync(article.Id).Returns(article);
        var request = new CreateCommentRequest { ArticleId = article.Id, Message = "コメント" };

        await Assert.ThrowsAsync<KeyNotFoundException>(() => this.service.ExecuteAsync(this.user.Id, request));

        await this.commentRepository.DidNotReceive().CreateAsync(Arg.Any<Comment>());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task 未公開の記事にも作者本人はコメントできる(bool isDraft)
    {
        var article = BuildUnpublishedArticle(this.user, isDraft);
        this.articleRepository.FindForceByIdAsync(article.Id).Returns(article);
        this.commentRepository.CreateAsync(Arg.Any<Comment>()).Returns(call => call.Arg<Comment>());

        await this.service.ExecuteAsync(this.user.Id, new CreateCommentRequest { ArticleId = article.Id, Message = "メモ" });

        await this.commentRepository.Received(1).CreateAsync(Arg.Is<Comment>(c => c.ArticleId == article.Id));
    }

    static Article BuildUnpublishedArticle(User author, bool isDraft)
    {
        var builder = new ArticleBuilder(author);
        return isDraft
            ? builder.Draft().Build()
            : builder.PublishedAt(TestTimeProvider.DefaultUtcNow.AddHours(1)).Build();
    }
}
