using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class GetCurrentUserService
{
    readonly IImageStorageGateway imageStorageGateway;

    public GetCurrentUserService(IImageStorageGateway imageStorageGateway)
    {
        this.imageStorageGateway = imageStorageGateway;
    }

    public Task<AuthResponse> ExecuteAsync(
        GetCurrentUserRequest request,
        UserId? currentUserId,
        string? userName,
        bool isEmailVerified
    )
    {
        var profileImage = currentUserId.HasValue
            ? this.imageStorageGateway.GetUserIconUrl(currentUserId.Value.Value.ToString())
            : null;

        return Task.FromResult(new AuthResponse
        {
            UserId = currentUserId,
            UserName = userName,
            UserIconImageUrl = profileImage,
            IsEmailVerified = isEmailVerified
        });
    }
}
