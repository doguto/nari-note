using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;

namespace NariNoteBackend.Application.Service;

public class GetLikedArticlesService
{
    readonly ILikeRepository likeRepository;

    public GetLikedArticlesService(ILikeRepository likeRepository)
    {
        this.likeRepository = likeRepository;
    }

    public async Task<GetLikedArticlesResponse> ExecuteAsync(GetLikedArticlesRequest request)
    {
        var (articles, totalCount) = await this.likeRepository.FindLikedArticleSummariesByUserAsync(request.UserId, request.Limit, request.Offset);

        var articleDtos = articles.Select(ArticleThumbnailDto.From).ToList();

        return new GetLikedArticlesResponse
        {
            UserId = request.UserId,
            Articles = articleDtos,
            TotalCount = totalCount
        };
    }
}
