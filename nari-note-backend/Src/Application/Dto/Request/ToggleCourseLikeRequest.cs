using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto.Request;

public class ToggleCourseLikeRequest
{
    public CourseId CourseId { get; set; }
}
