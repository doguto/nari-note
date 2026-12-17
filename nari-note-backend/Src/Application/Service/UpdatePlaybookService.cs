using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class UpdatePlaybookService
{
    readonly IPlaybookRepository playbookRepository;
    readonly TimeProvider timeProvider;

    public UpdatePlaybookService(IPlaybookRepository playbookRepository, TimeProvider timeProvider)
    {
        this.playbookRepository = playbookRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<UpdatePlaybookResponse> ExecuteAsync(UserId userId, UpdatePlaybookRequest request)
    {
        var name = request.Name.Trim();
        if (name.Length == 0) throw new ArgumentException("定跡の名前は必須です");

        var playbook = await this.playbookRepository.FindForceByIdAsync(request.Id);
        PlaybookAccess.EnsureOwner(playbook, userId);

        playbook.Name = name;
        playbook.UpdatedAt = this.timeProvider.UtcNow();
        await this.playbookRepository.UpdateAsync(playbook);
        return new UpdatePlaybookResponse();
    }
}
