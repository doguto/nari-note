namespace NariNoteBackend.Domain.Shogi;

public static class ShogiNotation
{
    const string FullWidthDigits = "０１２３４５６７８９";
    const string KanjiDigits = "〇一二三四五六七八九";

    public static string PieceName(PieceKind kind, bool promoted) => (kind, promoted) switch
    {
        (PieceKind.Pawn, true) => "と",
        (PieceKind.Lance, true) => "成香",
        (PieceKind.Knight, true) => "成桂",
        (PieceKind.Silver, true) => "成銀",
        (PieceKind.Bishop, true) => "馬",
        (PieceKind.Rook, true) => "龍",
        (PieceKind.Pawn, _) => "歩",
        (PieceKind.Lance, _) => "香",
        (PieceKind.Knight, _) => "桂",
        (PieceKind.Silver, _) => "銀",
        (PieceKind.Gold, _) => "金",
        (PieceKind.Bishop, _) => "角",
        (PieceKind.Rook, _) => "飛",
        _ => "玉",
    };

    public static string SideMark(Side side) => side == Side.Sente ? "▲" : "△";

    public static string SquareLabel(int square) => $"{FullWidthDigits[square / 9 + 1]}{KanjiDigits[square % 9 + 1]}";
}
