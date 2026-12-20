using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;
using NariNoteBackend.Infrastructure.Database;

namespace NariNoteBackend.Infrastructure.Repository;

public class ArticleRepository : IArticleRepository
{
    readonly NariNoteDbContext context;
    readonly TimeProvider timeProvider;

    public ArticleRepository(NariNoteDbContext context, TimeProvider timeProvider)
    {
        this.context = context;
        this.timeProvider = timeProvider;
    }

    public async Task<Article> CreateAsync(Article article)
    {
        this.context.Articles.Add(article);
        await this.context.SaveChangesAsync();
        return article;
    }

    public async Task<Article?> FindByIdAsync(ArticleId id)
    {
        var query = this.context.Articles
                            .Include(a => a.Author)
                            .Include(a => a.Course)
                            .Include(a => a.ArticleTags)
                            .ThenInclude(at => at.Tag)
                            .Include(a => a.Kifus)
                            .AsSplitQuery()
                            .Where(a => a.Id == id);

        return (await ToListWithLikeCountAsync(query)).FirstOrDefault();
    }

    public async Task<Article> FindForceWithoutRelationsByIdAsync(ArticleId id)
    {
        var article = await this.context.Articles.FirstOrDefaultAsync(a => a.Id == id);
        if (article == null) throw new KeyNotFoundException($"記事{id}が存在しません");

        return article;
    }

    public async Task<Article> FindForceByIdAsync(ArticleId id)
    {
        var article = await FindByIdAsync(id);
        if (article == null) throw new KeyNotFoundException($"記事{id}が存在しません");

        return article;
    }

    public async Task<Article> UpdateAsync(Article entity)
    {
        this.context.Articles.Update(entity);
        await this.context.SaveChangesAsync();
        return entity;
    }

    public async Task<List<ArticleSummary>> FindSummariesByAuthorAsync(UserId authorId)
    {
        var query = this.context.Articles
                           .Where(a => a.AuthorId == authorId)
                           .OrderByDescending(a => a.PublishedAt)
                           .ThenByDescending(a => a.Id);

        return await query.Select(ArticleSummaryProjection.FromArticle).ToListAsync();
    }

    public async Task<(List<ArticleSummary> Articles, int TotalCount)> FindSummariesByTagAsync(string tagName, int limit, int offset)
    {
        var now = this.timeProvider.UtcNow();
        var visibilityFilter = IsPubliclyVisible(now);

        // タグ ID を先に確定させ、プランナが ArticleTags.TagId の統計から件数を見積もれるようにする
        // タグ名は大文字小文字を区別せずに一致させる（大文字小文字違いの別タグも含む）
        var normalizedTagName = tagName.ToLowerInvariant();
        var tagIds = await this.context.Tags
                                  .Where(t => t.Name.ToLower() == normalizedTagName)
                                  .Select(t => t.Id)
                                  .ToListAsync();
        if (tagIds.Count == 0) return (new List<ArticleSummary>(), 0);

        // 講座の記事はタグ別の講座一覧側で講座として表示するため除外する
        var query = this.context.Articles
                           .Where(a => a.ArticleTags.Any(at => tagIds.Contains(at.TagId)))
                           .Where(IsStandalone())
                           .Where(visibilityFilter);

        var totalCount = await query.CountAsync();
        var articles = await query.OrderByDescending(a => a.PublishedAt)
                                  .ThenByDescending(a => a.Id)
                                  .Skip(offset)
                                  .Take(limit)
                                  .Select(ArticleSummaryProjection.FromArticle)
                                  .ToListAsync();

        return (articles, totalCount);
    }

    public async Task<(List<ArticleSummary> Articles, int TotalCount)> FindPublishedSummariesByAuthorAsync(UserId authorId, int limit, int offset)
    {
        var now = this.timeProvider.UtcNow();
        var visibilityFilter = IsPubliclyVisible(now);

        // 下書きに加え、公開日時を過ぎていない予約投稿も第三者には見せない
        // 講座に属する記事は講座一覧側で表示するため除外する
        var query = this.context.Articles
                           .Where(a => a.AuthorId == authorId)
                           .Where(IsStandalone())
                           .Where(visibilityFilter);

        var totalCount = await query.CountAsync();
        var articles = await query.OrderByDescending(a => a.PublishedAt)
                                  .ThenByDescending(a => a.Id)
                                  .Skip(offset)
                                  .Take(limit)
                                  .Select(ArticleSummaryProjection.FromArticle)
                                  .ToListAsync();

        return (articles, totalCount);
    }

    public async Task<Article> UpdateWithTagAsync(Article article, List<string>? tagNames = null)
    {
        this.context.Articles.Update(article);

        if (tagNames != null)
        {
            var existingArticleTags = await this.context.ArticleTags
                                                   .Where(at => at.ArticleId == article.Id)
                                                   .ToListAsync();
            this.context.ArticleTags.RemoveRange(existingArticleTags);

            if (tagNames.Count > 0)
            {
                var tags = await FindOrCreateTagsAsync(tagNames);
                var now = this.timeProvider.UtcNow();
                this.context.ArticleTags.AddRange(tags.Select(tag => new ArticleTag
                {
                    ArticleId = article.Id,
                    TagId = tag.Id,
                    CreatedAt = now,
                    Article = article,
                    Tag = tag
                }));
            }
        }

        await this.context.SaveChangesAsync();
        return article;
    }

    // タグ名は検索と同じく大文字小文字を区別せずに照合し、既存のタグがあれば表記が違ってもそれを使う
    async Task<List<Tag>> FindOrCreateTagsAsync(List<string> tagNames)
    {
        var names = tagNames.DistinctBy(name => name.ToLowerInvariant()).ToList();
        var normalizedNames = names.Select(name => name.ToLowerInvariant()).ToList();
        var existingTags = await this.context.Tags
                                     .Where(t => normalizedNames.Contains(t.Name.ToLower()))
                                     .OrderBy(t => t.Id)
                                     .ToListAsync();

        return names.Select(name =>
        {
            var tag = existingTags.FirstOrDefault(t => t.Name == name)
                      ?? existingTags.FirstOrDefault(t => t.Name.ToLowerInvariant() == name.ToLowerInvariant());
            if (tag != null) return tag;

            tag = new Tag { Name = name };
            this.context.Tags.Add(tag);
            existingTags.Add(tag);
            return tag;
        }).ToList();
    }

    public async Task DeleteAsync(ArticleId id)
    {
        var article = await this.context.Articles.FindAsync(id);
        if (article != null)
        {
            this.context.Articles.Remove(article);
            await this.context.SaveChangesAsync();
        }
    }

    public async Task<List<ArticleSummary>> FindLatestSingleSummariesAsync(int limit, int offset)
    {
        var now = this.timeProvider.UtcNow();
        var visibilityFilter = IsPubliclyVisible(now);

        // 講座の記事は取得しない
        var query = this.context.Articles
                           .Where(visibilityFilter)
                           .Where(IsStandalone())
                           .OrderByDescending(a => a.PublishedAt)
                           .ThenByDescending(a => a.Id)
                           .Skip(offset)
                           .Take(limit);

        return await query.Select(ArticleSummaryProjection.FromArticle).ToListAsync();
    }

    public async Task<List<ArticleSummary>> FindDraftSummariesByAuthorAsync(UserId authorId)
    {
        var query = this.context.Articles
                           .Where(a => a.AuthorId == authorId && !a.PublishedAt.HasValue)
                           .OrderByDescending(a => a.UpdatedAt)
                           .ThenByDescending(a => a.Id);

        return await query.Select(ArticleSummaryProjection.FromArticle).ToListAsync();
    }

    public async Task<(List<ArticleSummary> Articles, int TotalCount)> SearchSummariesAsync(string keyword, int limit, int offset)
    {
        var now = this.timeProvider.UtcNow();
        var searchFilter = IsPubliclyVisibleAndContainsKeyword(now, keyword);

        var query = this.context.Articles
                           .Where(IsStandalone())
                           .Where(searchFilter);

        var totalCount = await query.CountAsync();
        var articles = await query.OrderByDescending(a => a.CreatedAt)
                                  .ThenByDescending(a => a.Id)
                                  .Skip(offset)
                                  .Take(limit)
                                  .Select(ArticleSummaryProjection.FromArticle)
                                  .ToListAsync();

        return (articles, totalCount);
    }

    public async Task<int> CountByAuthorAsync(UserId authorId)
    {
        var now = this.timeProvider.UtcNow();
        var visibilityFilter = IsPubliclyVisible(now);

        // 作者別の記事一覧と件数を揃えるため、講座に属する記事は数えない
        return await this.context.Articles
                            .Where(a => a.AuthorId == authorId)
                            .Where(IsStandalone())
                            .Where(visibilityFilter)
                            .CountAsync();
    }

    // Likes 行をロードせず、サブクエリ COUNT でいいね数を取得して Article.LikeCount に設定します。
    static async Task<List<Article>> ToListWithLikeCountAsync(IQueryable<Article> query)
    {
        var rows = await query.Select(a => new { Article = a, LikeCount = a.Likes.Count() })
                              .ToListAsync();

        foreach (var row in rows) row.Article.LikeCount = row.LikeCount;

        return rows.Select(row => row.Article).ToList();
    }

    static Expression<Func<Article, bool>> IsPubliclyVisible(DateTime now)
    {
        // a.IsPubliclyVisible は DB に登録されたカラムではなく Property なため、Where 句では PublishedAt で判定する
        return a => a.PublishedAt.HasValue && a.PublishedAt!.Value <= now;
    }

    // 講座に属さない単発記事のフィルタ条件
    // 新着・検索・作者別・タグ別のように講座側にも同種の一覧がある一覧では、講座の記事を除外するために使う
    // いいね一覧のように講座側に対応する一覧が無いものでは使わない
    static Expression<Func<Article, bool>> IsStandalone()
    {
        return a => !a.CourseId.HasValue;
    }

    // 公開記事かつキーワードを含む記事のフィルタ条件を生成します。
    // 講座に属する記事は講座検索側で講座としてヒットさせるため、呼び出し側で IsStandalone と組み合わせます。
    static Expression<Func<Article, bool>> IsPubliclyVisibleAndContainsKeyword(DateTime now, string keyword)
    {
        return a => a.PublishedAt.HasValue && a.PublishedAt.Value <= now &&
                    (a.Title.Contains(keyword) || a.Body.Contains(keyword));
    }
}
