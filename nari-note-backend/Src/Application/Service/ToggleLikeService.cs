using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class ToggleLikeService
{
    readonly ILikeRepository likeRepository;
    readonly IArticleRepository articleRepository;
    readonly TimeProvider timeProvider;

    public ToggleLikeService(
        ILikeRepository likeRepository,
        IArticleRepository articleRepository,
        TimeProvider timeProvider)
    {
        this.likeRepository = likeRepository;
        this.articleRepository = articleRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<ToggleLikeResponse> ExecuteAsync(UserId userId, ToggleLikeRequest request)
    {
        var existing = await this.likeRepository.FindByUserAndArticleAsync(userId, request.ArticleId);
        bool isLiked;

        // 公開後に付けたいいねは、記事が下書きに戻されても本人が取り消せるように公開状態を問わない
        if (existing != null)
        {
            await this.likeRepository.DeleteAsync(existing.Id);
            isLiked = false;
        }
        else
        {
            var article = await this.articleRepository.FindForceByIdAsync(request.ArticleId);
            if (!article.IsPubliclyVisibleAt(this.timeProvider.UtcNow()) && article.AuthorId != userId) throw new KeyNotFoundException($"記事{request.ArticleId}が存在しません");

            await this.likeRepository.CreateAsync(
                new Like
                {
                    UserId = userId,
                    ArticleId = request.ArticleId,
                }
            );
            isLiked = true;
        }

        var currentCount = await this.likeRepository.CountByArticleAsync(request.ArticleId);

        return new ToggleLikeResponse
        {
            IsLiked = isLiked,
            CurrentLikeCount = currentCount
        };
    }
}
