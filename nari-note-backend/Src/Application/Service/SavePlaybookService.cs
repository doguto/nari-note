using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Shogi;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class SavePlaybookService
{
    readonly IPlaybookRepository playbookRepository;
    readonly TimeProvider timeProvider;

    public SavePlaybookService(IPlaybookRepository playbookRepository, TimeProvider timeProvider)
    {
        this.playbookRepository = playbookRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<SavePlaybookResponse> ExecuteAsync(UserId userId, SavePlaybookRequest request)
    {
        var playbook = await this.playbookRepository.FindForceGraphByIdAsync(request.Id);
        PlaybookAccess.EnsureOwner(playbook, userId);

        var graph = new PlaybookGraph(playbook, this.playbookRepository);
        foreach (var line in request.Lines)
        {
            graph.AddLine(line.Usis);
        }
        foreach (var fields in request.Nodes)
        {
            var node = graph.EnsureNode(graph.FindForceBoard(ShogiBoard.Normalize(fields.Sfen)));
            if (fields.Name != null) node.Name = fields.Name.Trim();
            if (fields.Memo != null) node.Memo = fields.Memo;
            if (fields.Size != null) node.Size = fields.Size.Value;
        }
        foreach (var join in request.Joins)
        {
            graph.Merge(graph.FindForceBoard(ShogiBoard.Normalize(join.TargetSfen)), graph.FindForceBoard(ShogiBoard.Normalize(join.Sfen)), join.IsFlipped);
        }

        playbook.UpdatedAt = this.timeProvider.UtcNow();
        await this.playbookRepository.SaveAsync();
        return new SavePlaybookResponse();
    }
}
