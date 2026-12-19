using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto;

public class ArticleThumbnailDto
{
    public ArticleId Id { get; set; }
    public required string Title { get; set; }
    public UserId AuthorId { get; set; }
    public required string AuthorName { get; set; }
    public string? UserIconImageUrl { get; set; }
    public List<string> Tags { get; set; } = new();
    public int LikeCount { get; set; }
    public bool IsPublished { get; set; }
    public DateTime? PublishedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public static ArticleThumbnailDto From(ArticleSummary summary)
    {
        return new ArticleThumbnailDto
        {
            Id = summary.Id,
            Title = summary.Title,
            AuthorId = summary.AuthorId,
            AuthorName = summary.AuthorName,
            UserIconImageUrl = summary.AuthorProfileImage,
            Tags = summary.TagNames,
            LikeCount = summary.LikeCount,
            IsPublished = summary.IsPublished,
            PublishedAt = summary.PublishedAt,
            UpdatedAt = summary.UpdatedAt
        };
    }
}
