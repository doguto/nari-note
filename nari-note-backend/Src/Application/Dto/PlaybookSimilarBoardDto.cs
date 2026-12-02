using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto;

public class PlaybookSimilarBoardDto
{
    public PlaybookBoardId BoardId { get; set; }
    public required string NodeName { get; set; }
    public required string Sfen { get; set; }

    // Sfen の局面を反転すると、表示中の局面に似ている
    public bool IsFlipped { get; set; }
}
