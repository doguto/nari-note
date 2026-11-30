using System.Runtime.CompilerServices;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Tests.Support.Fake;

public class FakeShogiEngineGateway : IShogiEngineGateway
{
    public bool IsEnabled { get; set; } = true;
    public List<EngineAnalysis> Analyses { get; } = new();
    public List<string> AnalyzedEngines { get; } = new();
    public List<int> AnalyzedLineCounts { get; } = new();
    public System.Exception? FailureAfterAnalyses { get; set; }

    public async IAsyncEnumerable<EngineAnalysis> AnalyzeAsync(
        string sfen,
        string engine,
        int lineCount,
        [EnumeratorCancellation] CancellationToken cancellationToken = default
    )
    {
        this.AnalyzedEngines.Add(engine);
        this.AnalyzedLineCounts.Add(lineCount);
        foreach (var analysis in this.Analyses.ToList())
        {
            await Task.Yield();
            yield return analysis;
        }
        if (this.FailureAfterAnalyses != null) throw this.FailureAfterAnalyses;
    }

    public void Reset()
    {
        this.IsEnabled = true;
        this.Analyses.Clear();
        this.FailureAfterAnalyses = null;
        this.AnalyzedEngines.Clear();
        this.AnalyzedLineCounts.Clear();
    }
}
