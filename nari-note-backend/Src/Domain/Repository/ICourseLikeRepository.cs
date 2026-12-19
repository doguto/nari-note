using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Domain.Repository;

public interface ICourseLikeRepository : IRepository<CourseLike, CourseLikeId>
{
    Task<CourseLike?> FindByUserAndCourseAsync(UserId userId, CourseId courseId);
    Task<int> CountByCourseAsync(CourseId courseId);
}
