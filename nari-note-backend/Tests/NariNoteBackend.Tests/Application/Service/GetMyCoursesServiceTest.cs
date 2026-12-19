using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.ReadModel;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class GetMyCoursesServiceTest
{
    readonly ICourseRepository courseRepository = Substitute.For<ICourseRepository>();
    readonly GetMyCoursesService service;

    public GetMyCoursesServiceTest()
    {
        this.service = new GetMyCoursesService(this.courseRepository);
    }

    [Fact]
    public async Task 自分の講座を下書きも含めて返す()
    {
        var ownerId = UserId.From(Guid.CreateVersion7());
        var published = new CourseSummary
        {
            Id = CourseId.From(Guid.CreateVersion7()),
            UserId = ownerId,
            UserName = "owner",
            Name = "公開中の講座",
            PublishedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc)
        };
        var draft = new CourseSummary
        {
            Id = CourseId.From(Guid.CreateVersion7()),
            UserId = ownerId,
            UserName = "owner",
            Name = "下書きの講座",
            Articles = [new CourseArticleSummary { Id = ArticleId.From(Guid.CreateVersion7()), Title = "下書き記事" }]
        };
        this.courseRepository.FindAllSummariesByAuthorAsync(ownerId).Returns(new List<CourseSummary> { published, draft });

        var response = await this.service.ExecuteAsync(ownerId);

        Assert.Equal(["公開中の講座", "下書きの講座"], response.Courses.Select(c => c.Name));
        Assert.Equal([true, false], response.Courses.Select(c => c.IsPublished));
        Assert.Equal("owner", response.Courses[0].UserName);
        Assert.Equal(["下書き記事"], response.Courses[1].ArticleNames);
    }
}
