using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class SearchCoursesServiceTest
{
    readonly ICourseRepository courseRepository = Substitute.For<ICourseRepository>();
    readonly SearchCoursesService service;

    public SearchCoursesServiceTest()
    {
        this.service = new SearchCoursesService(this.courseRepository);
    }

    [Fact]
    public async Task キーワードと件数と位置を指定して検索した講座を返す()
    {
        var summary = new CourseSummary
        {
            Id = CourseId.From(Guid.CreateVersion7()),
            UserId = UserId.From(Guid.CreateVersion7()),
            UserName = "owner",
            Name = "四間飛車講座",
            Articles = [new CourseArticleSummary { Id = ArticleId.From(Guid.CreateVersion7()), Title = "第1回" }],
            PublishedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
        };
        this.courseRepository.SearchSummariesAsync("四間飛車", 10, 20).Returns((new List<CourseSummary> { summary }, 21));

        var response = await this.service.ExecuteAsync(
            new SearchCoursesRequest { Keyword = "四間飛車", Limit = 10, Offset = 20 }
        );

        var dto = Assert.Single(response.Courses);
        Assert.Equal(summary.Id, dto.Id);
        Assert.Equal("四間飛車講座", dto.Name);
        Assert.Equal("owner", dto.UserName);
        Assert.Equal(["第1回"], dto.ArticleNames);
        Assert.Equal(21, response.TotalCount);
    }
}
