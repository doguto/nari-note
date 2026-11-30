using System.Text.Json;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

// エンジンは Lambda でも HTTP サーバーでも、結果を 1 行 1 JSON（NDJSON）で返し、失敗は {"error": ...} の行で伝える
public static class EngineStream
{
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    public static EngineAnalysis Parse(string line)
    {
        var message = JsonSerializer.Deserialize<Message>(line, JsonOptions)
            ?? throw new HttpRequestException("エンジンが空の応答を返しました");
        if (message.Error != null) throw new HttpRequestException($"エンジンがエラーを返しました: {message.Error}");
        return new EngineAnalysis { Depth = message.Depth, Lines = message.Lines };
    }

    class Message
    {
        public string? Error { get; init; }
        public int Depth { get; init; }
        public List<EngineLine> Lines { get; init; } = new();
    }
}
