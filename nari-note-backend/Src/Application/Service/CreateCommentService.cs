using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class CreateCommentService
{
    readonly ICommentRepository commentRepository;
    readonly IArticleRepository articleRepository;
    readonly TimeProvider timeProvider;

    public CreateCommentService(
        ICommentRepository commentRepository,
        IArticleRepository articleRepository,
        TimeProvider timeProvider)
    {
        this.commentRepository = commentRepository;
        this.articleRepository = articleRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<CreateCommentResponse> ExecuteAsync(UserId userId, CreateCommentRequest request)
    {
        var article = await this.articleRepository.FindForceByIdAsync(request.ArticleId);

        // コメント一覧の取得と同じく、未公開の記事は作者本人以外には存在自体を秘匿する
        if (!article.IsPubliclyVisibleAt(this.timeProvider.UtcNow()) && article.AuthorId != userId) throw new KeyNotFoundException($"記事{request.ArticleId}が存在しません");

        var comment = new Comment
        {
            UserId = userId,
            ArticleId = request.ArticleId,
            Message = request.Message
        };

        var createdComment = await this.commentRepository.CreateAsync(comment);

        return new CreateCommentResponse
        {
            Id = createdComment.Id,
            CreatedAt = createdComment.CreatedAt
        };
    }
}
