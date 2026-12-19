using System.ComponentModel.DataAnnotations;
using System.Net;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Middleware;

public class GlobalExceptionHandlerMiddleware
{
    // nginx の慣習に合わせ、クライアントが応答を待たずに切断したリクエストを表す
    public const int ClientClosedRequest = 499;

    const string InternalErrorMessage = "サーバーで問題が発生しました。しばらくしてから再度お試しください。";

    readonly ILogger<GlobalExceptionHandlerMiddleware> logger;
    readonly RequestDelegate next;
    readonly TimeProvider timeProvider;

    public GlobalExceptionHandlerMiddleware(
        RequestDelegate next,
        ILogger<GlobalExceptionHandlerMiddleware> logger,
        TimeProvider timeProvider
    )
    {
        this.next = next;
        this.logger = logger;
        this.timeProvider = timeProvider;
    }

    public async Task InvokeAsync(HttpContext httpContext)
    {
        try
        {
            await this.next(httpContext);
        }
        catch (OperationCanceledException) when (httpContext.RequestAborted.IsCancellationRequested)
        {
            this.logger.LogInformation("Request aborted by client: {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
            if (!httpContext.Response.HasStarted) httpContext.Response.StatusCode = ClientClosedRequest;
        }
        catch (Exception ex)
        {
            var statusCode = ToStatusCode(ex);
            var method = httpContext.Request.Method;
            var path = httpContext.Request.Path;

            if (statusCode == HttpStatusCode.InternalServerError)
            {
                this.logger.LogError(ex, "Unhandled exception: {Method} {Path}", method, path);
                // Serilog が ILogger を置き換えるため、Sentry にはログ経由ではなく直接送る
                SentrySdk.CaptureException(ex);
            }
            else
            {
                this.logger.LogWarning(
                    "Request failed with {StatusCode}: {Method} {Path} {ExceptionType} {ExceptionMessage}",
                    statusCode.AsInt(), method, path, ex.GetType().Name, ex.Message
                );
            }

            if (httpContext.Response.HasStarted) return;

            var response = new ErrorResponse
            {
                StatusCode = statusCode.AsInt(),
                Message = statusCode == HttpStatusCode.InternalServerError ? InternalErrorMessage : ex.Message,
                TimeStamp = this.timeProvider.UtcNow()
            };
            httpContext.Response.StatusCode = response.StatusCode;
            await httpContext.Response.WriteAsJsonAsync(response);
        }
    }

    public static HttpStatusCode ToStatusCode(Exception ex)
    {
        return ex switch
        {
            ArgumentException or ValidationException => HttpStatusCode.BadRequest,
            UnauthorizedAccessException => HttpStatusCode.Unauthorized,
            ForbiddenException => HttpStatusCode.Forbidden,
            KeyNotFoundException => HttpStatusCode.NotFound,
            ConflictException => HttpStatusCode.Conflict,
            TooManyRequestsException => HttpStatusCode.TooManyRequests,
            _ => HttpStatusCode.InternalServerError
        };
    }
}
