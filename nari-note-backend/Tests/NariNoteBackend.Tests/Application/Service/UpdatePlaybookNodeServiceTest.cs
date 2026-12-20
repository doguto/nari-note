using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class UpdatePlaybookNodeServiceTest
{
    readonly PlaybookBuilder builder;
    readonly User owner = new UserBuilder().Build();
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly UpdatePlaybookNodeService service;

    public UpdatePlaybookNodeServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbookRepository.FindForceGraphByIdAsync(this.Playbook.Id).Returns(this.Playbook);
        this.service = new UpdatePlaybookNodeService(this.playbookRepository, new TestTimeProvider());
    }

    Playbook Playbook => this.builder.Build();

    string Play(params string[] usis) => PlaybookBuilder.Play(this.Playbook.RootSfen, usis);

    UpdatePlaybookNodeRequest Request(string sfen) => new() { Id = this.Playbook.Id, Sfen = sfen };

    [Fact]
    public async Task ノードでない局面をノードにして名前を付け保存する()
    {
        var sfen = this.builder.Line("7g7f", "3c3d");
        var request = Request(sfen);
        request.Name = " 角道を開け合った形 ";
        request.Size = PlaybookNodeSize.Medium;

        await this.service.ExecuteAsync(this.owner.Id, request);

        var node = this.builder.BoardAt(sfen)!.Node;
        Assert.NotNull(node);
        Assert.Equal("角道を開け合った形", node.Name);
        Assert.Equal(PlaybookNodeSize.Medium, node.Size);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, this.Playbook.UpdatedAt);
        await this.playbookRepository.Received(1).SaveAsync();
    }

    [Fact]
    public async Task 項目を省略するとノードにするだけで既存の値は変えない()
    {
        var sfen = this.builder.Line("7g7f");
        var node = this.builder.Name(sfen, "角道を開けた形").Node!;

        await this.service.ExecuteAsync(this.owner.Id, Request(sfen));

        Assert.Same(node, this.builder.BoardAt(sfen)!.Node);
        Assert.Equal("角道を開けた形", node.Name);
    }

    [Fact]
    public async Task 名前もメモも消して小さくした手順の途中のノードは解除する()
    {
        this.builder.Line("7g7f", "3c3d");
        var board = this.builder.Name(this.Play("7g7f"), "角道を開けた形");
        var request = Request(board.Sfen);
        request.Name = "";

        await this.service.ExecuteAsync(this.owner.Id, request);

        Assert.Null(board.Node);
        Assert.Single(this.Playbook.Nodes);
    }

    [Fact]
    public async Task 名前を消しても分岐点のノードは残す()
    {
        this.builder.Line("7g7f", "3c3d");
        this.builder.Line("7g7f", "8c8d");
        var board = this.builder.Name(this.Play("7g7f"), "角道を開けた形");
        var request = Request(board.Sfen);
        request.Name = "";

        await this.service.ExecuteAsync(this.owner.Id, request);

        Assert.NotNull(board.Node);
        Assert.Equal("", board.Node.Name);
    }

    [Fact]
    public async Task 局面をまとめたノードは名前を消しても残す()
    {
        var target = this.builder.Name(this.builder.Line("7g7f"), "角道を開けた形");
        var other = this.builder.Name(this.builder.Line("2g2f"), "飛車先を突いた形");
        this.builder.Merge(target, other);
        var request = Request(target.Sfen);
        request.Name = "";

        await this.service.ExecuteAsync(this.owner.Id, request);

        Assert.NotNull(target.Node);
        Assert.Same(target.Node, other.Node);
    }

    [Fact]
    public async Task 空の名前を指定して新しく作ったノードは解除しない()
    {
        var sfen = this.builder.Line("7g7f", "3c3d");
        var request = Request(this.Play("7g7f"));
        request.Name = "";

        await this.service.ExecuteAsync(this.owner.Id, request);

        Assert.NotNull(this.builder.BoardAt(this.Play("7g7f"))!.Node);
        Assert.Null(this.builder.BoardAt(sfen)!.Node);
    }

    [Fact]
    public async Task 定跡に無い局面は404にする()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(() => this.service.ExecuteAsync(this.owner.Id, Request(this.Play("7g7f"))));

        await this.playbookRepository.DidNotReceive().SaveAsync();
    }

    [Fact]
    public async Task 持ち主以外は変更できない()
    {
        var sfen = this.builder.Line("7g7f");
        var request = Request(sfen);
        request.Name = "乗っ取り";

        await Assert.ThrowsAsync<ForbiddenException>(() => this.service.ExecuteAsync(new UserBuilder().Build().Id, request));

        Assert.Null(this.builder.BoardAt(sfen)!.Node);
        await this.playbookRepository.DidNotReceive().SaveAsync();
    }
}
