using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

public class HttpShogiEngineGateway : IShogiEngineGateway
{
    readonly HttpClient httpClient;

    public HttpShogiEngineGateway(HttpClient httpClient)
    {
        this.httpClient = httpClient;
    }

    public bool IsEnabled => true;

    public async IAsyncEnumerable<EngineAnalysis> AnalyzeAsync(
        string sfen,
        string engine,
        int lineCount,
        [EnumeratorCancellation] CancellationToken cancellationToken = default
    )
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "analyze")
        {
            Content = new StringContent(JsonSerializer.Serialize(new { sfen, engine, lineCount }, EngineStream.JsonOptions), Encoding.UTF8, "application/json"),
        };
        using var response = await this.httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        response.EnsureSuccessStatusCode();

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        while (await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            yield return EngineStream.Parse(line);
        }
    }
}
