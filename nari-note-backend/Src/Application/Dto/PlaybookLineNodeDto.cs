using System.ComponentModel.DataAnnotations;
using NariNoteBackend.Domain.Entity;

namespace NariNoteBackend.Application.Dto;

// 手順と一緒に保存する局面の名前・メモ・サイズ。その局面をノードにする
public class PlaybookLineNodeDto
{
    [Required(ErrorMessage = "局面は必須です")]
    [MaxLength(PlaybookBoard.SfenMaxLength)]
    public required string Sfen { get; set; }

    [MaxLength(PlaybookNode.NameMaxLength, ErrorMessage = "形の名前は100文字以内で入力してください")]
    public string? Name { get; set; }

    [MaxLength(PlaybookNode.MemoMaxLength, ErrorMessage = "研究メモは2000文字以内で入力してください")]
    public string? Memo { get; set; }

    public PlaybookNodeSize? Size { get; set; }
}
