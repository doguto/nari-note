using System.ComponentModel.DataAnnotations;
using NariNoteBackend.Domain.Entity;

namespace NariNoteBackend.Application.Dto;

// Sfen の局面を、TargetSfen の局面が属するノードに加える
public class PlaybookJoinDto
{
    [Required(ErrorMessage = "局面は必須です")]
    [MaxLength(PlaybookBoard.SfenMaxLength)]
    public required string Sfen { get; set; }

    [Required(ErrorMessage = "追加先の局面は必須です")]
    [MaxLength(PlaybookBoard.SfenMaxLength)]
    public required string TargetSfen { get; set; }

    // Sfen の局面を反転すると TargetSfen の局面に似ている
    public bool IsFlipped { get; set; }
}
