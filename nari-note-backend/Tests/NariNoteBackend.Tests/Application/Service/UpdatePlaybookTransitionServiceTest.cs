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

public class UpdatePlaybookTransitionServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly UpdatePlaybookTransitionService service;

    public UpdatePlaybookTransitionServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new UpdatePlaybookTransitionService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    UpdatePlaybookTransitionRequest Request(PlaybookBoardTransitionId transitionId, string condition) =>
        new() { Id = this.Playbook.Id, TransitionId = transitionId, Condition = condition };

    PlaybookBoardTransition TransitionOf(string from, string usi) =>
        this.Playbook.Transitions.Single(t => t.FromBoard.Sfen == from && t.Usi == usi);

    [Fact]
    public async Task ノードから出る遷移に前後の空白を除いた条件を付けて保存する()
    {
        this.builder.Line("7g7f");
        var transition = TransitionOf(this.Playbook.RootSfen, "7g7f");

        await this.service.ExecuteAsync(this.owner.Id, Request(transition.Id, " 先手が角道を開けたら "));

        Assert.Equal("先手が角道を開けたら", transition.Condition);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task ノードでない局面から出る遷移には条件を付けられない()
    {
        this.builder.Line("7g7f", "3c3d");
        var transition = TransitionOf(PlaybookBuilder.Play(this.Playbook.RootSfen, "7g7f"), "3c3d");

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(transition.Id, "後手が角道を開けたら"))
        );

        Assert.Equal("", transition.Condition);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は条件を変えられない()
    {
        this.builder.Line("7g7f");
        var transition = TransitionOf(this.Playbook.RootSfen, "7g7f");

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(new UserBuilder().Build().Id, Request(transition.Id, "乗っ取り"))
        );

        Assert.Equal("", transition.Condition);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 定跡に無い遷移は404にする()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(PlaybookBoardTransitionId.From(int.MaxValue), "条件"))
        );

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
