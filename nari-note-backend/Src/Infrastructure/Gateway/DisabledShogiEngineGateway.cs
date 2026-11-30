using System.Runtime.CompilerServices;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

// エンジンサービスの URL が設定されていない環境で使う。解析は行わない
public class DisabledShogiEngineGateway : IShogiEngineGateway
{
    public bool IsEnabled => false;

#pragma warning disable CS1998
    public async IAsyncEnumerable<EngineAnalysis> AnalyzeAsync(string sfen, string engine, int lineCount, [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        yield break;
    }
#pragma warning restore CS1998
}
