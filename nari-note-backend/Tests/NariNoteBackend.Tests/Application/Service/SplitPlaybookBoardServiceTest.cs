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

public class SplitPlaybookBoardServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly SplitPlaybookBoardService service;

    public SplitPlaybookBoardServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new SplitPlaybookBoardService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    SplitPlaybookBoardRequest Request(PlaybookBoardId boardId) => new() { Id = this.Playbook.Id, BoardId = boardId };

    [Fact]
    public async Task まとめたノードから局面を外して別のノードにし保存する()
    {
        var target = this.builder.Name(this.builder.Line("7g7f", "3c3d", "6g6f"), "四間飛車");
        var board = this.builder.Name(this.builder.Line("2g2f", "3c3d", "7g7f", "4c4d"), "後手四間飛車");
        this.builder.Merge(target, board, flipped: true);

        await this.service.ExecuteAsync(this.owner.Id, Request(board.Id));

        Assert.NotNull(board.Node);
        Assert.NotSame(target.Node, board.Node);
        Assert.False(board.IsFlipped);
        Assert.Single(target.Node!.Boards);
        this.playbookRepository.Received(1).AddNode(board.Node);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 局面が1つだけのノードは分けられない()
    {
        var board = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");

        await Assert.ThrowsAsync<InvalidOperationException>(() => this.service.ExecuteAsync(this.owner.Id, Request(board.Id)));

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は分けられない()
    {
        var target = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");
        var board = this.builder.Name(this.builder.Line("2g2f"), "飛車先を突いた形");
        this.builder.Merge(target, board);

        await Assert.ThrowsAsync<ForbiddenException>(
            () => this.service.ExecuteAsync(new UserBuilder().Build().Id, Request(board.Id))
        );

        Assert.Same(target.Node, board.Node);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 定跡に無い局面は404にする()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(
            () => this.service.ExecuteAsync(this.owner.Id, Request(PlaybookBoardId.From(Guid.CreateVersion7())))
        );

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
