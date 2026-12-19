namespace NariNoteBackend.Domain.Shogi;

// 辺の条件の候補を盤面から作る。候補を出すだけで、決めるのはユーザー
public static class ShogiFeatures
{
    const int MaxSuggestions = 5;
    const int MaxConditionUnits = 4;

    // others は同じ形にまとめた別の局面。current との違いを、current 側の状態として言葉にする
    public static List<string> ConditionSuggestions(ShogiBoard current, IEnumerable<ShogiBoard> others)
    {
        var suggestions = new List<string>();
        foreach (var other in others)
        {
            var units = ShogiDiff.Units(current, other);
            if (units.Count == 0 || units.Count > MaxConditionUnits) continue;

            var edgeFiles = units.Select(EdgePawnFile).ToList();
            if (edgeFiles.All(f => f.HasValue))
            {
                suggestions.Add(string.Join("、", edgeFiles.Distinct().Select(f => EdgeCondition(current, f!.Value))));
            }
            suggestions.Add(string.Join("、", units.Select(u => $"{ShogiNotation.SideMark(u.From.Side)}{ShogiNotation.PieceName(u.From.Kind, u.From.Promoted)}が{Where(u.From)}")));
        }
        return suggestions.Distinct().Take(MaxSuggestions).ToList();
    }

    static string EdgeCondition(ShogiBoard position, int file) => EdgeState(position, file) switch
    {
        (true, true) => $"{file}筋を突き合っている",
        (true, false) => $"{file}筋を▲だけ突いている",
        (false, true) => $"{file}筋を△だけ突いている",
        _ => $"{file}筋を突いていない",
    };

    static (bool Sente, bool Gote) EdgeState(ShogiBoard position, int file)
    {
        var sente = Find(position, Side.Sente, PieceKind.Pawn, false).Where(sq => sq / 9 + 1 == file).ToList();
        var gote = Find(position, Side.Gote, PieceKind.Pawn, false).Where(sq => sq / 9 + 1 == file).ToList();
        return (sente.Any(sq => sq % 9 < 6), gote.Any(sq => sq % 9 > 2));
    }

    static int? EdgePawnFile(DiffUnit unit)
    {
        if (unit.From.Kind != PieceKind.Pawn || unit.From.Side != unit.To.Side) return null;
        if (unit.From.Square is not { } from || unit.To.Square is not { } to) return null;
        var file = from / 9 + 1;
        return file is 1 or 9 && to / 9 + 1 == file ? file : null;
    }

    static string Where(PieceLocation location) =>
        location.Square is { } sq ? ShogiNotation.SquareLabel(sq) : "持駒";

    static IEnumerable<int> Find(ShogiBoard position, Side side, PieceKind kind, bool promoted)
    {
        for (var sq = 0; sq < 81; sq++)
        {
            if (position[sq] is { } p && p.Side == side && p.Kind == kind && p.Promoted == promoted) yield return sq;
        }
    }
}
