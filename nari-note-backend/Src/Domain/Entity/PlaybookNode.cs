using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Domain.Entity;

// グラフの点。名前と研究メモを持ち、似た局面をまとめると 1 つのノードに複数の局面が属する
[Index(nameof(PlaybookId))]
public class PlaybookNode : EntityBase
{
    public const int NameMaxLength = 100;
    public const int MemoMaxLength = 2000;

    [Key]
    public PlaybookNodeId Id { get; set; }

    [Required]
    public PlaybookId PlaybookId { get; set; }

    [MaxLength(NameMaxLength)]
    public string Name { get; set; } = "";

    [MaxLength(MemoMaxLength)]
    public string Memo { get; set; } = "";

    [MaxLength(10)]
    public PlaybookNodeSize Size { get; set; } = PlaybookNodeSize.Small;

    // 名前もメモも無く小さいノードは、分岐・合流のためだけのもの
    public bool IsBlank => Name.Length == 0 && Memo.Length == 0 && Size == PlaybookNodeSize.Small;

    // Navigation Properties
    public Playbook Playbook { get; set; } = null!;
    public List<PlaybookBoard> Boards { get; set; } = new();
}
