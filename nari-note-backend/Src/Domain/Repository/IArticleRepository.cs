using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Domain.Repository;

public interface IArticleRepository : IRepository<Article, ArticleId>
{
    // 関連データを読み込まない。作者・公開状態の確認など、記事の列だけで足りる場合に使う
    Task<Article> FindForceWithoutRelationsByIdAsync(ArticleId id);
    Task<List<ArticleSummary>> FindSummariesByAuthorAsync(UserId authorId);
    Task<(List<ArticleSummary> Articles, int TotalCount)> FindSummariesByTagAsync(string tagName, int limit, int offset);
    Task<(List<ArticleSummary> Articles, int TotalCount)> FindPublishedSummariesByAuthorAsync(UserId authorId, int limit, int offset);
    Task<Article> UpdateWithTagAsync(Article article, List<string>? tagNames = null);
    Task<List<ArticleSummary>> FindLatestSingleSummariesAsync(int limit, int offset);
    Task<List<ArticleSummary>> FindDraftSummariesByAuthorAsync(UserId authorId);
    Task<(List<ArticleSummary> Articles, int TotalCount)> SearchSummariesAsync(string keyword, int limit, int offset);
    Task<int> CountByAuthorAsync(UserId authorId);
}
