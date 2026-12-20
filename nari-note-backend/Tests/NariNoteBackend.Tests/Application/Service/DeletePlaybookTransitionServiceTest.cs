using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class DeletePlaybookTransitionServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly DeletePlaybookTransitionService service;

    public DeletePlaybookTransitionServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new DeletePlaybookTransitionService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    DeletePlaybookTransitionRequest Request(PlaybookBoardTransitionId transitionId) => new() { Id = this.Playbook.Id, TransitionId = transitionId };

    PlaybookBoardTransition TransitionOf(string from, string usi) =>
        this.Playbook.Transitions.Single(t => t.FromBoard.Sfen == from && t.Usi == usi);

    [Fact]
    public async Task 辺の途中の遷移を指定するとノードから出る辺を丸ごと削除して保存する()
    {
        this.builder.Line("7g7f", "3c3d", "2g2f");
        this.builder.Line("2g2f");
        var middle = TransitionOf(PlaybookBuilder.Play(this.Playbook.RootSfen, "7g7f"), "3c3d");

        await this.service.ExecuteAsync(this.owner.Id, Request(middle.Id));

        Assert.Equal(["2g2f"], this.Playbook.Transitions.Select(t => t.Usi));
        Assert.Equal(2, this.Playbook.Boards.Count);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は削除できない()
    {
        this.builder.Line("7g7f");
        var transition = Assert.Single(this.Playbook.Transitions);

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(new UserBuilder().Build().Id, Request(transition.Id))
        );

        Assert.Single(this.Playbook.Transitions);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 定跡に無い遷移は404にする()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(PlaybookBoardTransitionId.From(int.MaxValue)))
        );

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
