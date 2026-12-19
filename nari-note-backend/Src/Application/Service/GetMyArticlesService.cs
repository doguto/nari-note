using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class GetMyArticlesService
{
    readonly IArticleRepository articleRepository;

    public GetMyArticlesService(IArticleRepository articleRepository)
    {
        this.articleRepository = articleRepository;
    }

    public async Task<GetMyArticlesResponse> ExecuteAsync(UserId authorId)
    {
        var articles = await this.articleRepository.FindSummariesByAuthorAsync(authorId);

        var articleDtos = articles.Select(ArticleThumbnailDto.From).ToList();

        return new GetMyArticlesResponse
        {
            Articles = articleDtos
        };
    }
}
