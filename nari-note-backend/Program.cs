using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Application;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Service;
using NariNoteBackend.Extension;
using NariNoteBackend.Filter;
using NariNoteBackend.Infrastructure;
using NariNoteBackend.Infrastructure.Binding;
using NariNoteBackend.Infrastructure.Database;
using NariNoteBackend.Infrastructure.Job;
using NariNoteBackend.Middleware;
using Serilog;
using Serilog.Events;

var builder = WebApplication.CreateBuilder(args);

if (builder.Environment.IsDevelopment())
{
    builder.Configuration.AddJsonFile("secret.json", true, false);
}
// テスト時は WebApplicationFactory から設定を注入するため、SSM は参照しない
else if (!builder.Environment.IsEnvironment("Testing"))
{
    var appName = Environment.GetEnvironmentVariable("APP_NAME") ?? "nari-note";
    builder.Configuration.AddSystemsManager($"/{appName}/app", false);
    builder.Configuration.AddSystemsManager($"/{appName}/db", false);
}

// Sentry設定
builder.WebHost.UseSentry(o =>
{
    // sentry_dsn が無い環境（開発）では appsettings の Sentry:Dsn を使う。空文字は Sentry を無効にする指定（テスト）
    var sentryDsn = builder.Configuration["sentry_dsn"];
    if (sentryDsn != null) o.Dsn = sentryDsn;
    o.Debug = builder.Environment.IsDevelopment();
});

// CORS設定（許可する origin は環境ごとの appsettings で指定する）
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// Serilogの設定をsettings.jsonから取り込み
builder.Host.UseSerilog((context, configuration) =>
{
    configuration.ReadFrom.Configuration(context.Configuration)
                 // Outbox のポーリングは数秒おきに走るため、その SQL ログ等は出力しない（Warning 以上は残す）
                 .Filter.ByExcluding(logEvent =>
                     logEvent.Level < LogEventLevel.Warning
                     && logEvent.Properties.ContainsKey(OutboxProcessor.PollingLogProperty));
});

// ValueObject の設定
builder.Services.AddControllers(options => { options.ModelBinderProviders.Insert(0, new ValueObjectModelBinderProvider()); })
       .AddJsonOptions(options =>
       {
           options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
           options.JsonSerializerOptions.Converters.Add(new ValueObjectJsonConverterFactory());
           options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
       })
       .ConfigureApiBehaviorOptions(options =>
       {
           // モデル検証エラーも例外と同じ ErrorResponse 形式で返し、フロントが message を表示できるようにする
           options.InvalidModelStateResponseFactory = context =>
           {
               var messages = context.ModelState.Values
                                     .SelectMany(entry => entry.Errors)
                                     .Select(error => error.ErrorMessage)
                                     .Where(message => !string.IsNullOrEmpty(message))
                                     .Distinct();
               var timeProvider = context.HttpContext.RequestServices.GetRequiredService<TimeProvider>();

               return new BadRequestObjectResult(new ErrorResponse
               {
                   StatusCode = StatusCodes.Status400BadRequest,
                   Message = string.Join(" ", messages),
                   TimeStamp = timeProvider.UtcNow()
               });
           };
       });

builder.Services.AddHealthChecks().AddCheck<HealthCheckService>("health_check");
builder.Services.AddInfrastructureServices(builder.Configuration, builder.Environment);
builder.Services.AddApplicationServices();

var app = builder.Build();

// マイグレーション適用
using (var scope = app.Services.CreateScope())
{
    var context = scope.ServiceProvider.GetRequiredService<NariNoteDbContext>();
    // アプリ用ロールの statement_timeout で中断させない。接続はプール返却時の DISCARD ALL で元に戻る
    await context.Database.OpenConnectionAsync();
    await context.Database.ExecuteSqlRawAsync("SET statement_timeout = 0");
    await context.Database.MigrateAsync();
}

// 開発環境でのシードデータ投入
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<NariNoteDbContext>();
    await DataSeeder.SeedAsync(context);
    await BulkDataSeeder.SeedAsync(context);
}

// [NoTransaction] 等のエンドポイント情報を後続ミドルウェアで参照するため先頭に置く
app.UseRouting();

// CORSミドルウェアを登録（preflightリクエスト対応のため）
app.UseCors();

// SerilogによるAPIリクエストのログ出力を設定
app.UseSerilogRequestLogging();

// グローバル例外ハンドラーを最初に登録
app.UseMiddleware<GlobalExceptionHandlerMiddleware>();

// JWT認証ミドルウェアを登録
app.UseMiddleware<JwtAuthenticationMiddleware>();

// 書き込みリクエストのDBトランザクション管理
app.UseMiddleware<TransactionMiddleware>();

app.UseHttpsRedirection();

app.MapControllers();
// ヘルスチェックは監視ツール等から未認証で叩かれるため認証不要にする
app.MapHealthChecks("/health").WithMetadata(new AuthAttribute(AuthLevel.Anonymous));

app.Run();

// 結合テストの WebApplicationFactory<Program> から参照できるよう公開する
public partial class Program;
