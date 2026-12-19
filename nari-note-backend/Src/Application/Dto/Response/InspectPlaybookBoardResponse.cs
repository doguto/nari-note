using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto.Response;

// 局面について、サーバーで計算する情報。ノードでない局面では、局面の ID だけを返す
public class InspectPlaybookBoardResponse
{
    public PlaybookBoardId BoardId { get; set; }
    public List<PlaybookMemberDto> Members { get; set; } = new();
    public List<PlaybookSimilarBoardDto> Similar { get; set; } = new();
    public List<PlaybookConditionSuggestionDto> ConditionSuggestions { get; set; } = new();
}
