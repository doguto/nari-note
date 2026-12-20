using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Application.Helper;
using NariNoteBackend.Domain.Gateway;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class UploadArticleImageService
{
    readonly IImageStorageGateway imageStorageGateway;
    readonly TimeProvider timeProvider;

    public UploadArticleImageService(IImageStorageGateway imageStorageGateway, TimeProvider timeProvider)
    {
        this.imageStorageGateway = imageStorageGateway;
        this.timeProvider = timeProvider;
    }

    public async Task<UploadArticleImageResponse> ExecuteAsync(UserId userId, Stream stream, string contentType, long length)
    {
        ImageFileValidator.Validate(stream, contentType, length);

        var imageId = Guid.CreateVersion7(this.timeProvider.GetUtcNow()).ToString();
        var imageUrl = await this.imageStorageGateway.UploadArticleImageAsync(
            userId.Value.ToString(),
            imageId,
            stream,
            contentType
        );

        return new UploadArticleImageResponse { ImageUrl = imageUrl };
    }
}
