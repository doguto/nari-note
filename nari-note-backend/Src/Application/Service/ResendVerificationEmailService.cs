using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Exception;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class ResendVerificationEmailService
{
    readonly IEmailVerificationRepository emailVerificationRepository;
    readonly EmailMessageStore emailMessageStore;
    readonly IOutboxMessageRepository outboxMessageRepository;
    readonly TimeProvider timeProvider;
    readonly IUserRepository userRepository;

    public ResendVerificationEmailService(
        IUserRepository userRepository,
        IEmailVerificationRepository emailVerificationRepository,
        IOutboxMessageRepository outboxMessageRepository,
        EmailMessageStore emailMessageStore,
        TimeProvider timeProvider
    )
    {
        this.userRepository = userRepository;
        this.emailVerificationRepository = emailVerificationRepository;
        this.outboxMessageRepository = outboxMessageRepository;
        this.emailMessageStore = emailMessageStore;
        this.timeProvider = timeProvider;
    }

    public async Task<ResendVerificationEmailResponse> ExecuteAsync(UserId userId)
    {
        var user = await this.userRepository.FindForceByIdAsync(userId);
        if (user.IsEmailVerified) throw new ConflictException("メールアドレスは既に認証済みです");

        var now = this.timeProvider.UtcNow();
        var latest = await this.emailVerificationRepository.FindLatestByUserIdAsync(userId);
        // 連続送信を防ぐため、直近の送信から一定時間が経過するまで再送を拒否する
        if (AuthEmailCooldown.IsActive(latest?.CreatedAt, now))
        {
            throw new TooManyRequestsException("確認メールは送信済みです。しばらくしてから再度お試しください。");
        }

        // 発行済みのトークンは失効させない（有効期限内であれば、どの確認メールのリンクからでも認証できる）
        var guid = Guid.NewGuid();
        var emailVerification = new EmailVerification
        {
            UserId = user.Id,
            Token = guid.ToString(),
            ExpiresAt = now.AddHours(24)
        };
        await this.emailVerificationRepository.CreateAsync(emailVerification);

        await this.outboxMessageRepository.AddAsync(
            OutboxMessage.ForEmail(this.emailMessageStore.SignupMessage(user.Email, guid), now)
        );

        return new ResendVerificationEmailResponse();
    }
}
