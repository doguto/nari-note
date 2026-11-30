using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

public class HttpShogiEngineGateway : IShogiEngineGateway
{
    static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    readonly HttpClient httpClient;

    public HttpShogiEngineGateway(HttpClient httpClient)
    {
        this.httpClient = httpClient;
    }

    public bool IsEnabled => true;

    public async Task<List<EngineLine>> AnalyzeAsync(string sfen, string engine, int lineCount, CancellationToken cancellationToken = default)
    {
        var result = await this.PostAsync<AnalyzeResult>("analyze", new { sfen, engine, lineCount }, cancellationToken);
        return result.Lines;
    }

    async Task<T> PostAsync<T>(string path, object body, CancellationToken cancellationToken)
    {
        // PostAsJsonAsync は chunked で送るが、エンジンの http.server は Content-Length がないとボディを読めない
        using var content = new StringContent(JsonSerializer.Serialize(body, JsonOptions), Encoding.UTF8, "application/json");
        using var response = await this.httpClient.PostAsync(path, content, cancellationToken);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<T>(JsonOptions, cancellationToken)
            ?? throw new InvalidOperationException($"エンジンサービスの {path} が空の応答を返しました");
    }

    class AnalyzeResult
    {
        public List<EngineLine> Lines { get; init; } = new();
    }
}
