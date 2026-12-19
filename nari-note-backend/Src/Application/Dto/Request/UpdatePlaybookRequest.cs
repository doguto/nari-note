using System.ComponentModel.DataAnnotations;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto.Request;

public class UpdatePlaybookRequest
{
    public PlaybookId Id { get; set; }

    // 今は名前しか変えられないので必須。他の項目も変えられるようにしたら省略可にする
    [Required(ErrorMessage = "定跡の名前は必須です")]
    [MaxLength(100, ErrorMessage = "定跡の名前は100文字以内で入力してください")]
    public required string Name { get; set; }
}
