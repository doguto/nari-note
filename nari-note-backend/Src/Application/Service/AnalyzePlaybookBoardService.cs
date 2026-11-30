using System.Runtime.CompilerServices;
using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Shogi;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class AnalyzePlaybookBoardService
{
    const int PvLength = 8;

    readonly IPlaybookRepository playbookRepository;
    readonly IShogiEngineGateway shogiEngineGateway;

    public AnalyzePlaybookBoardService(IPlaybookRepository playbookRepository, IShogiEngineGateway shogiEngineGateway)
    {
        this.playbookRepository = playbookRepository;
        this.shogiEngineGateway = shogiEngineGateway;
    }

    // 権限と局面は流し始める前に確かめ、失敗をステータスコードで返せるようにする
    public async Task<IAsyncEnumerable<AnalyzePlaybookBoardResponse>> ExecuteAsync(UserId userId, AnalyzePlaybookBoardRequest request)
    {
        var playbook = await this.playbookRepository.FindForceByIdAsync(request.Id);
        PlaybookAccess.EnsureOwner(playbook, userId);
        if (!this.shogiEngineGateway.IsEnabled) return Unavailable();

        var shogi = ShogiBoard.FromSfen(request.Sfen);
        if (!shogi.IsValidTurn()) throw new ArgumentException("手番の側が相手の玉を取れる局面は解析できません");
        return this.Analyze(shogi.ToSfen(), shogi.Turn == Side.Sente, request);
    }

    async IAsyncEnumerable<AnalyzePlaybookBoardResponse> Analyze(
        string sfen,
        bool sente,
        AnalyzePlaybookBoardRequest request,
        [EnumeratorCancellation] CancellationToken cancellationToken = default
    )
    {
        await foreach (var analysis in this.shogiEngineGateway.AnalyzeAsync(sfen, request.Engine, request.LineCount, cancellationToken))
        {
            yield return new AnalyzePlaybookBoardResponse
            {
                IsAvailable = true,
                Depth = analysis.Depth,
                Lines = analysis.Lines.Select(l =>
                {
                    var labels = ShogiNotation.SequenceLabels(sfen, l.Pv.Take(PvLength));
                    return new EngineLineDto
                    {
                        Usi = l.Usi,
                        Label = labels.FirstOrDefault() ?? l.Usi,
                        Score = sente ? l.Score : -l.Score,
                        Pv = labels,
                    };
                }).ToList(),
            };
        }
    }

#pragma warning disable CS1998
    static async IAsyncEnumerable<AnalyzePlaybookBoardResponse> Unavailable()
    {
        yield return new AnalyzePlaybookBoardResponse { IsAvailable = false };
    }
#pragma warning restore CS1998
}
