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

public class MergePlaybookNodesService
{
    readonly IPlaybookRepository playbookRepository;
    readonly TimeProvider timeProvider;

    public MergePlaybookNodesService(IPlaybookRepository playbookRepository, TimeProvider timeProvider)
    {
        this.playbookRepository = playbookRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<MergePlaybookNodesResponse> ExecuteAsync(UserId userId, MergePlaybookNodesRequest request)
    {
        var playbook = await this.playbookRepository.FindForceGraphByIdAsync(request.Id);
        PlaybookAccess.EnsureOwner(playbook, userId);

        new PlaybookGraph(playbook, this.playbookRepository).Merge(
            PlaybookAccess.FindBoard(playbook, request.BoardId),
            PlaybookAccess.FindBoard(playbook, request.OtherBoardId),
            request.IsFlipped
        );

        playbook.UpdatedAt = this.timeProvider.UtcNow();
        await this.playbookRepository.SaveAsync();
        return new MergePlaybookNodesResponse();
    }
}
