namespace NariNoteBackend.Application.Dto.Response;

// 解析が深くなるたびに Server-Sent Events で 1 件ずつ返す
public class AnalyzePlaybookBoardResponse
{
    public bool IsAvailable { get; set; }
    public int Depth { get; set; }
    public List<EngineLineDto> Lines { get; set; } = new();
}
