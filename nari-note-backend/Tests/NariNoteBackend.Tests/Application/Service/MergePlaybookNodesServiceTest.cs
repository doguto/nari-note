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

public class MergePlaybookNodesServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly MergePlaybookNodesService service;

    public MergePlaybookNodesServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new MergePlaybookNodesService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    [Fact]
    public async Task 指定した局面のノードにもう一方の局面のノードをまとめて保存する()
    {
        var target = this.builder.Name(this.builder.Line("7g7f", "3c3d", "6g6f"), "四間飛車");
        var board = this.builder.Name(this.builder.Line("2g2f", "3c3d", "7g7f", "4c4d"), "後手四間飛車");
        var dropped = board.Node!;

        await this.service.ExecuteAsync(
            this.owner.Id,
            new MergePlaybookNodesRequest { Id = this.Playbook.Id, BoardId = target.Id, OtherBoardId = board.Id, IsFlipped = true }
        );

        Assert.Same(target.Node, board.Node);
        Assert.False(target.IsFlipped);
        Assert.True(board.IsFlipped);
        Assert.Equal("四間飛車", target.Node!.Name);
        this.playbookRepository.Received(1).RemoveNode(dropped);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外はまとめられない()
    {
        var target = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");
        var board = this.builder.Name(this.builder.Line("2g2f"), "飛車先を突いた形");

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(
                new UserBuilder().Build().Id,
                new MergePlaybookNodesRequest { Id = this.Playbook.Id, BoardId = target.Id, OtherBoardId = board.Id }
            )
        );

        Assert.NotSame(target.Node, board.Node);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 定跡に無い局面は404にする()
    {
        var target = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");

        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(
                this.owner.Id,
                new MergePlaybookNodesRequest
                {
                    Id = this.Playbook.Id,
                    BoardId = target.Id,
                    OtherBoardId = PlaybookBoardId.From(Guid.CreateVersion7())
                }
            )
        );

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
