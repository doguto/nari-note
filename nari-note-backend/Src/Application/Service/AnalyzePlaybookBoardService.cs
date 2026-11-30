using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Shogi;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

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

    public async Task<AnalyzePlaybookBoardResponse> ExecuteAsync(UserId userId, AnalyzePlaybookBoardRequest request)
    {
        var playbook = await this.playbookRepository.FindForceByIdAsync(request.Id);
        PlaybookAccess.EnsureOwner(playbook, userId);
        if (!this.shogiEngineGateway.IsEnabled) return new AnalyzePlaybookBoardResponse { IsAvailable = false };

        var shogi = ShogiBoard.FromSfen(request.Sfen);
        if (!shogi.IsValidTurn()) throw new ArgumentException("手番の側が相手の玉を取れる局面は解析できません");
        var sfen = shogi.ToSfen();
        var sente = shogi.Turn == Side.Sente;

        var lines = await this.shogiEngineGateway.AnalyzeAsync(sfen, request.Engine, request.LineCount);
        return new AnalyzePlaybookBoardResponse
        {
            IsAvailable = true,
            Lines = lines.Select(l =>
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
