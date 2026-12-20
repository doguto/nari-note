using NariNoteBackend.Application.Dto;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class SavePlaybookServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly SavePlaybookService service;

    public SavePlaybookServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new SavePlaybookService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    string Play(params string[] usis) => PlaybookBuilder.Play(this.Playbook.RootSfen, usis);

    PlaybookBoard BoardAt(params string[] usis) => this.Playbook.Boards.Single(b => b.Sfen == this.Play(usis));

    static PlaybookLineDto Line(params string[] usis) => new() { Usis = usis.ToList() };

    [Fact]
    public async Task 手順を足し局面をノードにして名前とメモとサイズを付け保存する()
    {
        var request = new SavePlaybookRequest
        {
            Id = this.Playbook.Id,
            Lines = [Line("7g7f", "3c3d", "2g2f")],
            Nodes = [new PlaybookLineNodeDto { Sfen = this.Play("7g7f", "3c3d"), Name = " 角道を開け合った形 ", Memo = "メモ", Size = PlaybookNodeSize.Medium }]
        };

        await this.service.ExecuteAsync(this.owner.Id, request);

        Assert.Equal(4, this.Playbook.Boards.Count);
        Assert.Equal(3, this.Playbook.Transitions.Count);
        var node = this.BoardAt("7g7f", "3c3d").Node;
        Assert.NotNull(node);
        Assert.Equal("角道を開け合った形", node.Name);
        Assert.Equal("メモ", node.Memo);
        Assert.Equal(PlaybookNodeSize.Medium, node.Size);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 省略した項目は既存のノードの値のままにする()
    {
        this.builder.Line("7g7f");
        var node = this.builder.Name(this.Play("7g7f"), "角道を開けた形").Node!;
        node.Memo = "既存のメモ";

        await this.service.ExecuteAsync(
            this.owner.Id,
            new SavePlaybookRequest { Id = this.Playbook.Id, Nodes = [new PlaybookLineNodeDto { Sfen = this.Play("7g7f"), Size = PlaybookNodeSize.Large }] }
        );

        Assert.Equal("角道を開けた形", node.Name);
        Assert.Equal("既存のメモ", node.Memo);
        Assert.Equal(PlaybookNodeSize.Large, node.Size);
    }

    [Fact]
    public async Task 指定した局面を追加先の局面のノードに加える()
    {
        var target = this.Play("7g7f", "3c3d", "6g6f");
        var board = this.Play("2g2f", "3c3d", "7g7f", "4c4d");
        var request = new SavePlaybookRequest
        {
            Id = this.Playbook.Id,
            Lines = [Line("7g7f", "3c3d", "6g6f"), Line("2g2f", "3c3d", "7g7f", "4c4d")],
            Nodes = [new PlaybookLineNodeDto { Sfen = target, Name = "四間飛車" }],
            Joins = [new PlaybookJoinDto { Sfen = board, TargetSfen = target, IsFlipped = true }]
        };

        await this.service.ExecuteAsync(this.owner.Id, request);

        var targetBoard = this.Playbook.Boards.Single(b => b.Sfen == target);
        var joinedBoard = this.Playbook.Boards.Single(b => b.Sfen == board);
        Assert.Same(targetBoard.Node, joinedBoard.Node);
        Assert.True(joinedBoard.IsFlipped);
        Assert.Equal("四間飛車", targetBoard.Node!.Name);
    }

    [Fact]
    public async Task 定跡に無い局面を指定すると保存しない()
    {
        var request = new SavePlaybookRequest
        {
            Id = this.Playbook.Id,
            Nodes = [new PlaybookLineNodeDto { Sfen = this.Play("7g7f"), Name = "角道を開けた形" }]
        };

        await Assert.ThrowsAsync<KeyNotFoundException>(() => this.service.ExecuteAsync(this.owner.Id, request));

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は保存できない()
    {
        var request = new SavePlaybookRequest { Id = this.Playbook.Id, Lines = [Line("7g7f")] };

        await Assert.ThrowsAsync<ForbiddenException>(() => this.service.ExecuteAsync(new UserBuilder().Build().Id, request));

        Assert.Single(this.Playbook.Boards);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
