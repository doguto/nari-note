using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class GetDraftArticlesService
{
    readonly IArticleRepository articleRepository;

    public GetDraftArticlesService(IArticleRepository articleRepository)
    {
        this.articleRepository = articleRepository;
    }

    public async Task<GetDraftArticlesResponse> ExecuteAsync(UserId authorId)
    {
        var articles = await this.articleRepository.FindDraftSummariesByAuthorAsync(authorId);

        var articleDtos = articles.Select(ArticleThumbnailDto.From).ToList();

        return new GetDraftArticlesResponse
        {
            Articles = articleDtos
        };
    }
}
