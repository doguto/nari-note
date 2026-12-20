using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Application.Service;

public class UploadUserIconService
{
    readonly IImageStorageGateway imageStorageGateway;
    readonly TimeProvider timeProvider;
    readonly IUserRepository userRepository;

    public UploadUserIconService(
        IImageStorageGateway imageStorageGateway,
        IUserRepository userRepository,
        TimeProvider timeProvider
    )
    {
        this.imageStorageGateway = imageStorageGateway;
        this.userRepository = userRepository;
        this.timeProvider = timeProvider;
    }

    public async Task<UploadUserIconResponse> ExecuteAsync(UserId userId, Stream stream, string contentType, long length)
    {
        ImageFileValidator.Validate(stream, contentType, length);

        var iconUrl = await this.imageStorageGateway.UploadUserIconAsync(userId.Value.ToString(), stream, contentType);

        var user = await this.userRepository.FindForceByIdAsync(userId);
        user.ProfileImage = iconUrl;
        user.UpdatedAt = this.timeProvider.UtcNow();
        await this.userRepository.UpdateAsync(user);

        return new UploadUserIconResponse { UserIconImageUrl = iconUrl };
    }
}
