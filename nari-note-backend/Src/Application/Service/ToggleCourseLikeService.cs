using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class ToggleCourseLikeService
{
    readonly ICourseLikeRepository courseLikeRepository;
    readonly ICourseRepository courseRepository;
    readonly TimeProvider timeProvider;

    public ToggleCourseLikeService(
        ICourseLikeRepository courseLikeRepository,
        ICourseRepository courseRepository,
        TimeProvider timeProvider)
    {
        this.courseLikeRepository = courseLikeRepository;
        this.courseRepository = courseRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<ToggleCourseLikeResponse> ExecuteAsync(UserId userId, ToggleCourseLikeRequest request)
    {
        var existing = await this.courseLikeRepository.FindByUserAndCourseAsync(userId, request.CourseId);
        bool isLiked;

        // 公開後に付けたいいねは、講座が下書きに戻されても本人が取り消せるように公開状態を問わない
        if (existing != null)
        {
            await this.courseLikeRepository.DeleteAsync(existing.Id);
            isLiked = false;
        }
        else
        {
            var course = await this.courseRepository.FindForceByIdAsync(request.CourseId);
            if (!course.IsPubliclyVisibleAt(this.timeProvider.UtcNow()) && course.UserId != userId) throw new KeyNotFoundException($"ID: {request.CourseId} の講座が見つかりません");

            await this.courseLikeRepository.CreateAsync(
                new CourseLike
                {
                    UserId = userId,
                    CourseId = request.CourseId,
                }
            );
            isLiked = true;
        }

        var currentCount = await this.courseLikeRepository.CountByCourseAsync(request.CourseId);

        return new ToggleCourseLikeResponse
        {
            IsLiked = isLiked,
            CurrentLikeCount = currentCount
        };
    }
}
