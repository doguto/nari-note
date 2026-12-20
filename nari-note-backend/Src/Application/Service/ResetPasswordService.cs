using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class ResetPasswordService
{
    readonly IPasswordResetTokenRepository passwordResetTokenRepository;
    readonly TimeProvider timeProvider;
    readonly IUserRepository userRepository;

    public ResetPasswordService(
        IUserRepository userRepository,
        IPasswordResetTokenRepository passwordResetTokenRepository,
        TimeProvider timeProvider
    )
    {
        this.userRepository = userRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<ResetPasswordResponse> ExecuteAsync(ResetPasswordRequest request)
    {
        var passwordResetToken = await this.passwordResetTokenRepository.FindByTokenAsync(request.Token);
        if (passwordResetToken == null) throw new ArgumentException("無効なトークンです");
        if (passwordResetToken.IsUsed) throw new ArgumentException("このトークンは既に使用されています");
        if (passwordResetToken.ExpiresAt < this.timeProvider.UtcNow()) throw new ArgumentException("トークンの有効期限が切れています");

        passwordResetToken.IsUsed = true;
        await this.passwordResetTokenRepository.UpdateAsync(passwordResetToken);

        var user = passwordResetToken.User;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        user.UpdatedAt = this.timeProvider.UtcNow();
        await this.userRepository.UpdateAsync(user);

        return new ResetPasswordResponse();
    }
}
