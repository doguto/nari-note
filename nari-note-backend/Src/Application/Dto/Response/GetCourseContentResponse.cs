namespace NariNoteBackend.Application.Dto.Response;

public class GetCourseContentResponse
{
    public required CourseContentDto Course { get; set; }
    public bool IsLiked { get; set; }
}
