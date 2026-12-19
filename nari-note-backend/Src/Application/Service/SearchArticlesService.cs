using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;

namespace NariNoteBackend.Application.Service;

public class SearchArticlesService
{
    readonly IArticleRepository articleRepository;

    public SearchArticlesService(IArticleRepository articleRepository)
    {
        this.articleRepository = articleRepository;
    }

    public async Task<SearchArticlesResponse> ExecuteAsync(SearchArticlesRequest request)
    {
        var (articles, totalCount) = await this.articleRepository.SearchSummariesAsync(request.Keyword, request.Limit, request.Offset);

        var articleDtos = articles.Select(ArticleThumbnailDto.From).ToList();

        return new SearchArticlesResponse
        {
            Articles = articleDtos,
            TotalCount = totalCount
        };
    }
}
