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

public class UnlinkPlaybookNodeServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly UnlinkPlaybookNodeService service;

    public UnlinkPlaybookNodeServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new UnlinkPlaybookNodeService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    UnlinkPlaybookNodeRequest Request(PlaybookNodeId nodeId) => new() { Id = this.Playbook.Id, NodeId = nodeId };

    [Fact]
    public async Task ノードを解除して局面を手順の途中に戻し保存する()
    {
        this.builder.Line("7g7f", "3c3d");
        var board = this.builder.Name(PlaybookBuilder.Play(this.Playbook.RootSfen, "7g7f"), "角道を開けた形");
        var node = board.Node!;

        await this.service.ExecuteAsync(this.owner.Id, Request(node.Id));

        Assert.Null(board.Node);
        Assert.DoesNotContain(node, this.Playbook.Nodes);
        Assert.Equal(3, this.Playbook.Boards.Count);
        this.playbookRepository.Received(1).RemoveNode(node);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 分岐点のノードは解除できない()
    {
        this.builder.Line("7g7f", "3c3d");
        this.builder.Line("7g7f", "8c8d");
        var junction = this.builder.BoardAt(PlaybookBuilder.Play(this.Playbook.RootSfen, "7g7f"))!;

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(junction.Node!.Id))
        );

        Assert.NotNull(junction.Node);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は解除できない()
    {
        var board = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(new UserBuilder().Build().Id, Request(board.Node!.Id))
        );

        Assert.NotNull(board.Node);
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
