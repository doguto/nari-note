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

public class DeletePlaybookNodeServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly DeletePlaybookNodeService service;

    public DeletePlaybookNodeServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new DeletePlaybookNodeService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    DeletePlaybookNodeRequest Request(PlaybookNodeId nodeId) => new() { Id = this.Playbook.Id, NodeId = nodeId };

    [Fact]
    public async Task ノードとその先にしかない局面を削除して保存する()
    {
        var end = this.builder.Line("7g7f", "3c3d", "2g2f");
        var node = this.builder.Name(PlaybookBuilder.Play(this.Playbook.RootSfen, "7g7f", "3c3d"), "角道を開け合った形").Node!;

        await this.service.ExecuteAsync(this.owner.Id, Request(node.Id));

        Assert.DoesNotContain(node, this.Playbook.Nodes);
        Assert.Equal([this.Playbook.RootSfen], this.Playbook.Boards.Select(b => b.Sfen));
        Assert.DoesNotContain(this.Playbook.Boards, b => b.Sfen == end);
        Assert.Empty(this.Playbook.Transitions);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 開始局面のノードは削除できない()
    {
        this.builder.Line("7g7f");

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(this.builder.Root.Node!.Id))
        );

        Assert.Equal(2, this.Playbook.Boards.Count);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は削除できない()
    {
        var node = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形").Node!;

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(new UserBuilder().Build().Id, Request(node.Id))
        );

        Assert.Contains(node, this.Playbook.Nodes);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 定跡に無いノードは404にする()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(PlaybookNodeId.From(int.MaxValue)))
        );

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
