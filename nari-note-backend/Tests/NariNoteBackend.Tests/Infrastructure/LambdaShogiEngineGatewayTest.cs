using System.Net;
using System.Text;
using System.Text.Json;
using Amazon.Lambda;
using Amazon.Lambda.Model;
using Amazon.Runtime;
using Amazon.Runtime.EventStreams;
using NariNoteBackend.Infrastructure.Gateway;
using NariNoteBackend.Tests.Support;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace NariNoteBackend.Tests.Infrastructure;

public class LambdaShogiEngineGatewayTest
{
    const string FunctionName = "nari-note-shogi-engine";

    readonly IAmazonLambda lambda = Substitute.For<IAmazonLambda>();
    readonly LambdaShogiEngineGateway gateway;

    public LambdaShogiEngineGatewayTest()
    {
        this.gateway = new LambdaShogiEngineGateway(this.lambda, FunctionName);
    }

    void Throw(System.Exception exception, Action<InvokeWithResponseStreamRequest>? capture = null)
    {
        this.lambda.InvokeWithResponseStreamAsync(Arg.Do<InvokeWithResponseStreamRequest>(r => capture?.Invoke(r)), Arg.Any<CancellationToken>())
            .ThrowsAsync(exception);
    }

    static IEventStreamEvent Chunk(string text) => new InvokeResponseStreamUpdate { Payload = new MemoryStream(Encoding.UTF8.GetBytes(text)) };

    static IEventStreamEvent Chunk(byte[] bytes) => new InvokeResponseStreamUpdate { Payload = new MemoryStream(bytes) };

    [Fact]
    public async Task 解析は_action_と局面とエンジンと候補数をストリーミングの呼び出しで送る()
    {
        InvokeWithResponseStreamRequest? sent = null;
        Throw(new AmazonClientException("stop"), r => sent = r);

        await Assert.ThrowsAsync<HttpRequestException>(() => this.gateway.AnalyzeAsync("sfen-a", "tsuyouraou-micro", 5).ToListAsync());

        Assert.Equal(FunctionName, sent!.FunctionName);
        Assert.Equal(ResponseStreamingInvocationType.RequestResponse, sent.InvocationType);
        var payload = JsonDocument.Parse(sent.Payload).RootElement;
        Assert.Equal("analyze", payload.GetProperty("action").GetString());
        Assert.Equal("sfen-a", payload.GetProperty("sfen").GetString());
        Assert.Equal("tsuyouraou-micro", payload.GetProperty("engine").GetString());
        Assert.Equal(5, payload.GetProperty("line_count").GetInt32());
    }

    [Fact]
    public async Task ペイロードの区切りにかかわらず行ごとに返す()
    {
        var multibyte = Encoding.UTF8.GetBytes("{\"error\":\"終了\"}\n");
        var events = new[]
        {
            Chunk("{\"depth\":1,\"lines\":[]}\n{\"dep"),
            Chunk("th\":2,\"lines\":[]}\n"),
            Chunk(multibyte[..12]),
            Chunk(multibyte[12..]),
            new InvokeWithResponseStreamCompleteEvent(),
        };

        var lines = await LambdaShogiEngineGateway.ReadLinesAsync(events.ToAsyncEnumerable()).ToListAsync();

        Assert.Equal(["{\"depth\":1,\"lines\":[]}", "{\"depth\":2,\"lines\":[]}", "{\"error\":\"終了\"}"], lines);
    }

    [Fact]
    public async Task 改行で終わらない最後の行も返し途中で切れた文字は置換文字にする()
    {
        var truncated = Encoding.UTF8.GetBytes("{\"error\":\"終")[..^1];
        var events = new[] { Chunk("{\"depth\":1,\"lines\":[]}\n{\"dep"), Chunk("th\":2}"), Chunk("\n"), Chunk(truncated) };

        var lines = await LambdaShogiEngineGateway.ReadLinesAsync(events.ToAsyncEnumerable()).ToListAsync();

        Assert.Equal(["{\"depth\":1,\"lines\":[]}", "{\"depth\":2}", "{\"error\":\"�"], lines);
    }

    [Fact]
    public async Task 関数がエラーで終わったら_HttpRequestException_にする()
    {
        var events = new[] { new InvokeWithResponseStreamCompleteEvent { ErrorCode = "Unhandled", ErrorDetails = "engine crashed" } };

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => LambdaShogiEngineGateway.ReadLinesAsync(events.ToAsyncEnumerable()).ToListAsync());
        Assert.Contains("engine crashed", ex.Message);
    }

    [Fact]
    public void エンジンがエラーの行を返したら_HttpRequestException_にする()
    {
        var ex = Assert.Throws<HttpRequestException>(() => EngineStream.Parse("""{"error": "エンジンが終了しました"}"""));
        Assert.Contains("エンジンが終了しました", ex.Message);
    }

    [Fact]
    public void 結果の行から深さと読み筋を読む()
    {
        var analysis = EngineStream.Parse("""{"depth": 7, "lines": [{"usi": "2g2f", "score": 73, "pv": ["2g2f", "8c8d"]}]}""");

        Assert.Equal(7, analysis.Depth);
        var line = Assert.Single(analysis.Lines);
        Assert.Equal("2g2f", line.Usi);
        Assert.Equal(73, line.Score);
        Assert.Equal(["2g2f", "8c8d"], line.Pv);
    }

    [Fact]
    public async Task 同時実行数の上限で断られたら_429_の_HttpRequestException_にする()
    {
        Throw(new TooManyRequestsException("Rate exceeded"));

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => this.gateway.AnalyzeAsync("sfen-a", "tsuyouraou-micro", 3).ToListAsync());
        Assert.Equal(HttpStatusCode.TooManyRequests, ex.StatusCode);
    }

    [Fact]
    public async Task クライアント側でタイムアウトしたら_HttpRequestException_にする()
    {
        Throw(new TaskCanceledException("The request was canceled due to the configured HttpClient.Timeout"));

        await Assert.ThrowsAsync<HttpRequestException>(() => this.gateway.AnalyzeAsync("sfen-a", "tsuyouraou-mini", 3).ToListAsync());
    }

    [Fact]
    public async Task 呼び出し元が止めたときはキャンセルのまま伝える()
    {
        using var cts = new CancellationTokenSource();
        cts.Cancel();
        Throw(new TaskCanceledException());

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => this.gateway.AnalyzeAsync("sfen-a", "tsuyouraou-mini", 3, cts.Token).ToListAsync());
    }
}
