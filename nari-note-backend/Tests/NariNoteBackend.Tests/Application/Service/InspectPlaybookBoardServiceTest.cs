using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class InspectPlaybookBoardServiceTest
{
    readonly IPlaybookRepository repository = Substitute.For<IPlaybookRepository>();
    readonly User owner = new UserBuilder().Build();
    readonly PlaybookBuilder builder;
    readonly InspectPlaybookBoardService service;

    public InspectPlaybookBoardServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        var playbook = this.builder.Build();
        this.repository.FindForceGraphByIdAsync(playbook.Id).Returns(playbook);
        this.service = new InspectPlaybookBoardService(this.repository);
    }

    Task<InspectPlaybookBoardResponse> Inspect(string sfen) =>
        this.service.ExecuteAsync(this.owner.Id, new InspectPlaybookBoardRequest { Id = this.builder.Build().Id, Sfen = sfen });

    [Fact]
    public async Task 端歩だけ違うノードを似た盤面として返す()
    {
        var a = this.builder.Line("7g7f", "3c3d", "2g2f");
        var b = this.builder.Line("9g9f", "9c9d", "7g7f", "3c3d", "2g2f");
        var boardA = this.builder.Name(a, "角道を開けた形");
        var boardB = this.builder.Name(b, "端歩を突き合った形");

        var response = await this.Inspect(b);

        Assert.Equal(boardB.Id, response.BoardId);
        var similar = Assert.Single(response.Similar);
        Assert.Equal(boardA.Id, similar.BoardId);
        Assert.Equal("角道を開けた形", similar.NodeName);
        Assert.Equal(boardA.Sfen, similar.Sfen);
    }

    [Fact]
    public async Task 反転すると似ているノードを反転の印付きで返す()
    {
        var sente = this.builder.Name(this.builder.Line("7g7f", "3c3d", "6g6f"), "四間飛車");
        var gote = this.builder.Name(this.builder.Line("2g2f", "3c3d", "7g7f", "4c4d"), "後手四間飛車");

        var response = await this.Inspect(sente.Sfen);

        var similar = Assert.Single(response.Similar, s => s.BoardId == gote.Id);
        Assert.True(similar.IsFlipped);
    }

    [Fact]
    public async Task 反転してまとめた局面があれば先後の違いを条件の候補に出す()
    {
        this.builder.Line("7g7f", "3c3d", "6g6f", "8c8d");
        this.builder.Line("2g2f", "3c3d", "7g7f", "4c4d", "2f2e");
        var root = this.builder.Build().RootSfen;
        var sente = this.builder.Name(PlaybookBuilder.Play(root, "7g7f", "3c3d", "6g6f"), "四間飛車");
        var gote = this.builder.Name(PlaybookBuilder.Play(root, "2g2f", "3c3d", "7g7f", "4c4d"), "後手四間飛車");
        this.builder.Merge(sente, gote, flipped: true);

        var response = await this.Inspect(gote.Sfen);

        Assert.Contains(response.Members, m => m.BoardId == gote.Id && m.IsFlipped);
        var suggestions = Assert.Single(response.ConditionSuggestions).Suggestions;
        Assert.Equal("▲側が後手", suggestions[0]);
    }

    [Fact]
    public async Task ノードに属さない局面は局面のIDだけを返す()
    {
        this.builder.Line("7g7f", "3c3d", "2g2f");
        var sfen = PlaybookBuilder.Play(this.builder.Build().RootSfen, "7g7f");

        var response = await this.Inspect(sfen);

        Assert.Equal(this.builder.BoardAt(sfen)!.Id, response.BoardId);
        Assert.Empty(response.Members);
        Assert.Empty(response.Similar);
        Assert.Empty(response.ConditionSuggestions);
    }

    [Fact]
    public async Task 定跡に無い局面は扱わない()
    {
        await Assert.ThrowsAsync<KeyNotFoundException>(() => this.Inspect(PlaybookBuilder.Play(this.builder.Build().RootSfen, "2g2f")));
    }

    [Fact]
    public async Task まとめた局面の違いから遷移の条件の候補を出す()
    {
        this.builder.Line("7g7f", "3c3d", "2g2f", "4a3b");
        this.builder.Line("9g9f", "9c9d", "7g7f", "3c3d", "2g2f", "4a3b");
        var boardA = this.builder.Name(PlaybookBuilder.Play(this.builder.Build().RootSfen, "7g7f", "3c3d", "2g2f"), "角道");
        var boardB = this.builder.Name(PlaybookBuilder.Play(this.builder.Build().RootSfen, "9g9f", "9c9d", "7g7f", "3c3d", "2g2f"), "角道（端歩）");
        this.builder.Merge(boardA, boardB);

        var response = await this.Inspect(boardB.Sfen);

        Assert.Equal(2, response.Members.Count);
        Assert.Contains(response.Members, m => m.BoardId == boardA.Id && m.IsRepresentative);
        var suggestions = Assert.Single(response.ConditionSuggestions).Suggestions;
        Assert.NotEmpty(suggestions);
    }
}
