using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Security;

namespace NariNoteBackend.Application.Service;

public class SignInService
{
    readonly IJwtHelper jwtHelper;
    readonly IUserRepository userRepository;

    public SignInService(
        IUserRepository userRepository,
        IJwtHelper jwtHelper
    )
    {
        this.userRepository = userRepository;
        this.jwtHelper = jwtHelper;
    }

    public async Task<(AuthResponse Response, string Token)> ExecuteAsync(SignInRequest request)
    {
        var user = await this.userRepository.FindByUsernameOrEmailAsync(request.UsernameOrEmail);
        if (user == null) throw new ArgumentException("ユーザー名またはパスワードが正しくありません");

        var isPasswordValid = BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash);
        if (!isPasswordValid) throw new ArgumentException("ユーザー名またはパスワードが正しくありません");

        var token = this.jwtHelper.GenerateToken(user);

        var response = new AuthResponse
        {
            UserId = user.Id,
            IsEmailVerified = user.IsEmailVerified
        };
        return (response, token);
    }
}
