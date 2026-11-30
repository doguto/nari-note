using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Amazon.Lambda;
using Amazon.Lambda.Model;
using Amazon.Runtime;
using Amazon.Runtime.EventStreams;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

public class LambdaShogiEngineGateway : IShogiEngineGateway
{
    readonly IAmazonLambda lambda;
    readonly string functionName;

    public LambdaShogiEngineGateway(IAmazonLambda lambda, string functionName)
    {
        this.lambda = lambda;
        this.functionName = functionName;
    }

    public bool IsEnabled => true;

    public async IAsyncEnumerable<EngineAnalysis> AnalyzeAsync(
        string sfen,
        string engine,
        int lineCount,
        [EnumeratorCancellation] CancellationToken cancellationToken = default
    )
    {
        using var response = await this.InvokeAsync(new { action = "analyze", sfen, engine, lineCount }, cancellationToken);
        await foreach (var line in ReadLinesAsync(response.EventStream, cancellationToken))
        {
            yield return EngineStream.Parse(line);
        }
    }

    // 呼び出し側は HTTP のエンジンサービスと同じく HttpRequestException で失敗を扱うので、それに揃える
    async Task<InvokeWithResponseStreamResponse> InvokeAsync(object payload, CancellationToken cancellationToken)
    {
        try
        {
            return await this.lambda.InvokeWithResponseStreamAsync(
                new InvokeWithResponseStreamRequest
                {
                    FunctionName = this.functionName,
                    InvocationType = ResponseStreamingInvocationType.RequestResponse,
                    Payload = new MemoryStream(JsonSerializer.SerializeToUtf8Bytes(payload, EngineStream.JsonOptions)),
                },
                cancellationToken
            );
        }
        catch (TooManyRequestsException ex)
        {
            throw new HttpRequestException($"エンジンの同時実行数の上限に達しました: {ex.Message}", ex, HttpStatusCode.TooManyRequests);
        }
        catch (System.Exception ex) when (ex is AmazonServiceException or AmazonClientException)
        {
            throw new HttpRequestException($"エンジンの呼び出しに失敗しました: {ex.Message}", ex);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            throw new HttpRequestException("エンジンの呼び出しがタイムアウトしました", ex);
        }
    }

    // ペイロードの区切りは行の区切りと一致しないので、行がそろってから返す
    public static async IAsyncEnumerable<string> ReadLinesAsync(
        IAsyncEnumerable<IEventStreamEvent> events,
        [EnumeratorCancellation] CancellationToken cancellationToken = default
    )
    {
        var decoder = Encoding.UTF8.GetDecoder();
        var buffer = new StringBuilder();
        await foreach (var e in events.WithCancellation(cancellationToken))
        {
            if (e is InvokeWithResponseStreamCompleteEvent complete && !string.IsNullOrEmpty(complete.ErrorCode))
            {
                throw new HttpRequestException($"エンジンがエラーを返しました: {complete.ErrorCode} {complete.ErrorDetails}");
            }
            if (e is not InvokeResponseStreamUpdate update) continue;

            var bytes = update.Payload.ToArray();
            var chars = new char[decoder.GetCharCount(bytes, 0, bytes.Length)];
            decoder.GetChars(bytes, 0, bytes.Length, chars, 0);
            buffer.Append(chars);

            var text = buffer.ToString();
            var end = text.LastIndexOf('\n');
            if (end < 0) continue;
            buffer.Clear().Append(text, end + 1, text.Length - end - 1);
            foreach (var line in text[..end].Split('\n'))
            {
                if (!string.IsNullOrWhiteSpace(line)) yield return line;
            }
        }
        if (!string.IsNullOrWhiteSpace(buffer.ToString())) yield return buffer.ToString();
    }
}
