namespace NariNoteBackend.Domain.Gateway;

public class EngineLine
{
    public required string Usi { get; init; }
    // 手番側から見た評価値（cp）。詰みは ±32000 付近
    public required int Score { get; init; }
    public required List<string> Pv { get; init; }
}

// 深さ 0 で候補が無ければ終局している
public class EngineAnalysis
{
    public required int Depth { get; init; }
    public required List<EngineLine> Lines { get; init; }
}

// 局面を解析するエンジンサービス。API サーバーとは別のマシンで動かす
public interface IShogiEngineGateway
{
    bool IsEnabled { get; }

    // エンジンは時間の上限まで読み、全候補の深さがそろうたびに結果を返す
    IAsyncEnumerable<EngineAnalysis> AnalyzeAsync(string sfen, string engine, int lineCount, CancellationToken cancellationToken = default);
}
