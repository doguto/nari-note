using System.ComponentModel.DataAnnotations;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto.Request;

public class SavePlaybookRequest
{
    public PlaybookId Id { get; set; }

    [MaxLength(100, ErrorMessage = "一度に保存できる手順は100本までです")]
    public List<PlaybookLineDto> Lines { get; set; } = new();

    [MaxLength(300, ErrorMessage = "一度に保存できるノードは300個までです")]
    public List<PlaybookLineNodeDto> Nodes { get; set; } = new();

    [MaxLength(300, ErrorMessage = "一度に保存できるノードへの追加は300件までです")]
    public List<PlaybookJoinDto> Joins { get; set; } = new();
}
