using System.Net;
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Shogi;
using NariNoteBackend.Tests.Support;
using NariNoteBackend.Tests.Support.Builder;
using NSubstitute;

namespace NariNoteBackend.Tests.Application.Service;

public class AnalyzePlaybookBoardServiceTest
{
    readonly IPlaybookRepository playbookRepository = Substitute.For<IPlaybookRepository>();
    readonly IShogiEngineGateway shogiEngineGateway = Substitute.For<IShogiEngineGateway>();
    readonly User owner = new UserBuilder().Build();
    readonly PlaybookBuilder builder;
    readonly Playbook playbook;
    readonly AnalyzePlaybookBoardService service;

    public AnalyzePlaybookBoardServiceTest()
    {
        this.builder = new PlaybookBuilder(this.owner);
        this.playbook = this.builder.Build();
        this.playbookRepository.FindForceByIdAsync(this.playbook.Id).Returns(this.playbook);
        this.shogiEngineGateway.IsEnabled.Returns(true);
        this.service = new AnalyzePlaybookBoardService(this.playbookRepository, this.shogiEngineGateway);
    }

    void Respond(string sfen, string engine, int lineCount, params EngineAnalysis[] analyses)
    {
        this.shogiEngineGateway.AnalyzeAsync(sfen, engine, lineCount, Arg.Any<CancellationToken>()).Returns(analyses.ToAsyncEnumerable());
    }

    static EngineAnalysis Analysis(int depth, params EngineLine[] lines) => new() { Depth = depth, Lines = lines.ToList() };

    [Fact]
    public async Task 選んだエンジンで解析し読み筋を記譜にし評価値を先手から見た値にする()
    {
        var sfen = this.builder.Line("7g7f");
        Respond(sfen, AnalysisEngine.TsuyouraouMicro, 5, Analysis(12, new EngineLine { Usi = "3c3d", Score = 50, Pv = ["3c3d", "8h2b+", "3a2b"] }));

        var responses = await (await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = sfen, Engine = AnalysisEngine.TsuyouraouMicro, LineCount = 5 })).ToListAsync();

        var response = Assert.Single(responses);
        Assert.True(response.IsAvailable);
        Assert.Equal(12, response.Depth);
        var line = Assert.Single(response.Lines);
        Assert.Equal("△３四歩", line.Label);
        Assert.Equal(-50, line.Score);
        Assert.Equal(["△３四歩", "▲２二角成", "△同　銀"], line.Pv);
    }

    [Fact]
    public async Task 解析が深くなるたびに結果を返す()
    {
        var sfen = this.builder.Root.Sfen;
        Respond(
            sfen,
            AnalysisEngine.TsuyouraouMini,
            1,
            Analysis(1, new EngineLine { Usi = "7g7f", Score = 60, Pv = ["7g7f"] }),
            Analysis(2, new EngineLine { Usi = "2g2f", Score = 70, Pv = ["2g2f"] })
        );

        var responses = await (await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 1 })).ToListAsync();

        Assert.Equal([1, 2], responses.Select(r => r.Depth));
        Assert.Equal(["▲７六歩", "▲２六歩"], responses.Select(r => r.Lines.Single().Label));
    }

    [Fact]
    public async Task エンジンが無い環境では使えないことを返す()
    {
        this.shogiEngineGateway.IsEnabled.Returns(false);

        var responses = await (await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = this.builder.Root.Sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 })).ToListAsync();

        Assert.False(Assert.Single(responses).IsAvailable);
        this.shogiEngineGateway.DidNotReceiveWithAnyArgs().AnalyzeAsync(null!, null!, 0);
    }

    [Fact]
    public async Task 持ち主以外は解析できない()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            this.service.ExecuteAsync(new UserBuilder().Build().Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = this.builder.Root.Sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 })
        );
    }

    [Fact]
    public async Task 保存していない局面も解析できる()
    {
        const string sfen = "lnsgkgsnl/1r5b1/ppppppppp/9/9/2P6/PP1PPPPPP/1B5R1/LNSGKGSNL w - 1";
        Respond(sfen, AnalysisEngine.TsuyouraouMini, 3, Analysis(5, new EngineLine { Usi = "3c3d", Score = 10, Pv = ["3c3d"] }));

        var responses = await (await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 })).ToListAsync();

        Assert.Equal("△３四歩", Assert.Single(Assert.Single(responses).Lines).Label);
    }

    [Fact]
    public async Task エンジンの同時実行数の上限で断られたらTooManyRequestsExceptionになる()
    {
        var sfen = this.builder.Root.Sfen;
        this.shogiEngineGateway.AnalyzeAsync(sfen, AnalysisEngine.TsuyouraouMini, 3, Arg.Any<CancellationToken>())
            .Returns(Throwing(new HttpRequestException("Rate exceeded", null, HttpStatusCode.TooManyRequests)));

        var responses = await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 });

        await Assert.ThrowsAsync<TooManyRequestsException>(() => responses.ToListAsync());
    }

    [Fact]
    public async Task エンジンのその他の失敗はHttpRequestExceptionのまま()
    {
        var sfen = this.builder.Root.Sfen;
        this.shogiEngineGateway.AnalyzeAsync(sfen, AnalysisEngine.TsuyouraouMini, 3, Arg.Any<CancellationToken>())
            .Returns(Throwing(new HttpRequestException("engine crashed")));

        var responses = await this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = sfen, Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 });

        await Assert.ThrowsAsync<HttpRequestException>(() => responses.ToListAsync());
    }

#pragma warning disable CS1998
    static async IAsyncEnumerable<EngineAnalysis> Throwing(System.Exception ex)
    {
        throw ex;
#pragma warning disable CS0162
        yield break;
#pragma warning restore CS0162
    }
#pragma warning restore CS1998

    [Fact]
    public async Task 形式の正しくない局面はArgumentExceptionになる()
    {
        await Assert.ThrowsAsync<ArgumentException>(() =>
            this.service.ExecuteAsync(this.owner.Id, new AnalyzePlaybookBoardRequest { Id = this.playbook.Id, Sfen = "xx", Engine = AnalysisEngine.TsuyouraouMini, LineCount = 3 })
        );
    }
}
