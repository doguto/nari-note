using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Middleware;
using NariNoteBackend.Tests.Support;

namespace NariNoteBackend.Tests.Middleware;

public class GlobalExceptionHandlerMiddlewareTest
{
    public static TheoryData<Exception, HttpStatusCode> ExceptionStatusCodes => new()
    {
        { new ArgumentException("x"), HttpStatusCode.BadRequest },
        { new ArgumentNullException("x"), HttpStatusCode.BadRequest },
        { new ArgumentOutOfRangeException("x"), HttpStatusCode.BadRequest },
        { new ValidationException("x"), HttpStatusCode.BadRequest },
        { new UnauthorizedAccessException("x"), HttpStatusCode.Unauthorized },
        { new ForbiddenException("x"), HttpStatusCode.Forbidden },
        { new KeyNotFoundException("x"), HttpStatusCode.NotFound },
        { new ConflictException("x"), HttpStatusCode.Conflict },
        { new TooManyRequestsException("x"), HttpStatusCode.TooManyRequests },
        { new InvalidOperationException("x"), HttpStatusCode.InternalServerError },
        { new TimeoutException("x"), HttpStatusCode.InternalServerError },
        { new NariNoteException(), HttpStatusCode.InternalServerError },
        { new Exception("x"), HttpStatusCode.InternalServerError }
    };

    [Theory]
    [MemberData(nameof(ExceptionStatusCodes))]
    public async Task 例外の種類に応じたステータスコードで応答する(Exception exception, HttpStatusCode expected)
    {
        var context = await InvokeAsync(exception);

        Assert.Equal((int)expected, context.Response.StatusCode);
        Assert.Equal((int)expected, (await ReadAsync(context)).StatusCode);
    }

    [Fact]
    public async Task クライアントエラーは例外のメッセージを返す()
    {
        var context = await InvokeAsync(new ArgumentException("自分自身はフォローできません"));

        var body = await ReadAsync(context);
        Assert.Equal("自分自身はフォローできません", body.Message);
        Assert.Equal(TestTimeProvider.DefaultUtcNow, body.TimeStamp);
    }

    [Fact]
    public async Task サーバーエラーは内部のメッセージを返さない()
    {
        var context = await InvokeAsync(new InvalidOperationException("JWT Secret is not configured"));

        Assert.DoesNotContain("JWT", (await ReadAsync(context)).Message);
    }

    [Fact]
    public async Task クライアントが切断したリクエストは応答本文を書かない()
    {
        using var aborted = new CancellationTokenSource();
        await aborted.CancelAsync();
        var context = CreateContext();
        context.RequestAborted = aborted.Token;

        await CreateMiddleware(new OperationCanceledException(aborted.Token)).InvokeAsync(context);

        Assert.Equal(GlobalExceptionHandlerMiddleware.ClientClosedRequest, context.Response.StatusCode);
        Assert.Equal(0, context.Response.Body.Length);
    }

    [Fact]
    public async Task 切断されていないリクエストのキャンセルはサーバーエラーとして扱う()
    {
        var context = await InvokeAsync(new OperationCanceledException());

        Assert.Equal((int)HttpStatusCode.InternalServerError, context.Response.StatusCode);
    }

    static DefaultHttpContext CreateContext()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        return context;
    }

    static GlobalExceptionHandlerMiddleware CreateMiddleware(Exception exception)
    {
        return new GlobalExceptionHandlerMiddleware(
            _ => throw exception,
            NullLogger<GlobalExceptionHandlerMiddleware>.Instance,
            new TestTimeProvider()
        );
    }

    static async Task<DefaultHttpContext> InvokeAsync(Exception exception)
    {
        var context = CreateContext();
        await CreateMiddleware(exception).InvokeAsync(context);
        return context;
    }

    static async Task<ErrorResponse> ReadAsync(HttpContext context)
    {
        context.Response.Body.Position = 0;
        var body = await JsonSerializer.DeserializeAsync<ErrorResponse>(
            context.Response.Body,
            new JsonSerializerOptions(JsonSerializerDefaults.Web)
        );
        return body ?? throw new InvalidOperationException("Response body is empty");
    }
}
