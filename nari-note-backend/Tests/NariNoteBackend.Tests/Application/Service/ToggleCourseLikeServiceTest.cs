using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace NariNoteBackend.Tests.Application.Service;

public class ToggleCourseLikeServiceTest
{
    readonly Course course = new CourseBuilder(new UserBuilder().Build()).Build();
    readonly ICourseLikeRepository courseLikeRepository = Substitute.For<ICourseLikeRepository>();
    readonly ICourseRepository courseRepository = Substitute.For<ICourseRepository>();
    readonly ToggleCourseLikeService service;
    readonly TestTimeProvider timeProvider = new();
    readonly User user = new UserBuilder().Build();

    public ToggleCourseLikeServiceTest()
    {
        this.service = new ToggleCourseLikeService(this.courseLikeRepository, this.courseRepository, this.timeProvider);
        this.courseRepository.FindForceByIdAsync(this.course.Id).Returns(this.course);
    }

    [Fact]
    public async Task 未いいねならいいねする()
    {
        this.courseLikeRepository.CountByCourseAsync(this.course.Id).Returns(3);

        var response = await this.service.ExecuteAsync(
            this.user.Id,
            new ToggleCourseLikeRequest { CourseId = this.course.Id }
        );

        Assert.True(response.IsLiked);
        Assert.Equal(3, response.CurrentLikeCount);
        await this.courseLikeRepository.Received(1).CreateAsync(
            Arg.Is<CourseLike>(l => l.UserId == this.user.Id && l.CourseId == this.course.Id)
        );
    }

    [Fact]
    public async Task いいね済みならいいねを解除する()
    {
        var existing = TestEntity.CourseLike(this.user, this.course);
        existing.Id = CourseLikeId.From(10);
        this.courseLikeRepository.FindByUserAndCourseAsync(this.user.Id, this.course.Id).Returns(existing);
        this.courseLikeRepository.CountByCourseAsync(this.course.Id).Returns(2);

        var response = await this.service.ExecuteAsync(
            this.user.Id,
            new ToggleCourseLikeRequest { CourseId = this.course.Id }
        );

        Assert.False(response.IsLiked);
        Assert.Equal(2, response.CurrentLikeCount);
        await this.courseLikeRepository.Received(1).DeleteAsync(existing.Id);
        await this.courseLikeRepository.DidNotReceive().CreateAsync(Arg.Any<CourseLike>());
    }

    [Fact]
    public async Task 存在しない講座にはいいねしない()
    {
        var courseId = CourseId.From(Guid.CreateVersion7());
        this.courseRepository.FindForceByIdAsync(courseId).ThrowsAsync(new KeyNotFoundException());

        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.user.Id, new ToggleCourseLikeRequest { CourseId = courseId })
        );

        await this.courseLikeRepository.DidNotReceive().CreateAsync(Arg.Any<CourseLike>());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task 未公開の講座には作成者以外はいいねできない(bool isDraft)
    {
        var unpublished = BuildUnpublishedCourse(new UserBuilder().Build(), isDraft);
        this.courseRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.user.Id, new ToggleCourseLikeRequest { CourseId = unpublished.Id })
        );

        await this.courseLikeRepository.DidNotReceive().CreateAsync(Arg.Any<CourseLike>());
    }

    [Fact]
    public async Task 未公開の講座にも作成者本人はいいねできる()
    {
        var unpublished = BuildUnpublishedCourse(this.user, true);
        this.courseRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        var response = await this.service.ExecuteAsync(this.user.Id, new ToggleCourseLikeRequest { CourseId = unpublished.Id });

        Assert.True(response.IsLiked);
        await this.courseLikeRepository.Received(1).CreateAsync(Arg.Is<CourseLike>(l => l.CourseId == unpublished.Id));
    }

    [Fact]
    public async Task 未公開になった講座でもいいね済みなら解除できる()
    {
        var unpublished = BuildUnpublishedCourse(new UserBuilder().Build(), true);
        var existing = TestEntity.CourseLike(this.user, unpublished);
        existing.Id = CourseLikeId.From(11);
        this.courseLikeRepository.FindByUserAndCourseAsync(this.user.Id, unpublished.Id).Returns(existing);
        this.courseRepository.FindForceByIdAsync(unpublished.Id).Returns(unpublished);

        var response = await this.service.ExecuteAsync(this.user.Id, new ToggleCourseLikeRequest { CourseId = unpublished.Id });

        Assert.False(response.IsLiked);
        await this.courseLikeRepository.Received(1).DeleteAsync(existing.Id);
    }

    static Course BuildUnpublishedCourse(User owner, bool isDraft)
    {
        var builder = new CourseBuilder(owner);
        return isDraft
            ? builder.Draft().Build()
            : builder.PublishedAt(TestTimeProvider.DefaultUtcNow.AddHours(1)).Build();
    }
}
