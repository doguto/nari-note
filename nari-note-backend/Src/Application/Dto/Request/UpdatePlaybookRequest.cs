using System.ComponentModel.DataAnnotations;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Dto.Request;

public class UpdatePlaybookRequest
{
    public PlaybookId Id { get; set; }

    [Required(ErrorMessage = "定跡の名前は必須です")]
    [MaxLength(100, ErrorMessage = "定跡の名前は100文字以内で入力してください")]
    public required string Name { get; set; }
}
