using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace NariNoteBackend.Controller.Result;

// 要素ができるたびに data: イベントとして書き出す。書き始める前の失敗は例外のまま GlobalExceptionHandlerMiddleware に任せる
public class ServerSentEventsResult<T> : IActionResult
{
    readonly IAsyncEnumerable<T> events;

    public ServerSentEventsResult(IAsyncEnumerable<T> events)
    {
        this.events = events;
    }

    public async Task ExecuteResultAsync(ActionContext context)
    {
        var httpContext = context.HttpContext;
        var response = httpContext.Response;
        var cancellationToken = httpContext.RequestAborted;
        var jsonOptions = httpContext.RequestServices.GetRequiredService<IOptions<JsonOptions>>().Value.JsonSerializerOptions;

        try
        {
            await foreach (var item in this.events.WithCancellation(cancellationToken))
            {
                if (!response.HasStarted)
                {
                    response.ContentType = "text/event-stream";
                    response.Headers.CacheControl = "no-cache";
                    // nginx にバッファさせず、届いた順にクライアントへ流させる
                    response.Headers["X-Accel-Buffering"] = "no";
                }
                await response.WriteAsync($"data: {JsonSerializer.Serialize(item, jsonOptions)}\n\n", cancellationToken);
                await response.Body.FlushAsync(cancellationToken);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
        }
        catch (Exception ex) when (response.HasStarted)
        {
            // 書き始めた後はステータスコードを変えられないので、error イベントで伝える
            httpContext.RequestServices.GetRequiredService<ILogger<ServerSentEventsResult<T>>>().LogError(ex, "Server-sent events stream failed");
            SentrySdk.CaptureException(ex);
            await response.WriteAsync("event: error\ndata: {}\n\n", CancellationToken.None);
        }
    }
}
