using Amazon.S3;
using Amazon.S3.Model;
using NariNoteBackend.Domain.Gateway;

namespace NariNoteBackend.Infrastructure.Gateway;

public class S3ImageStorageGateway : IImageStorageGateway
{
    readonly string bucketName;
    readonly string domain;
    readonly Lazy<AmazonS3Client> s3Client = new(() => new AmazonS3Client());

    public S3ImageStorageGateway(IConfiguration configuration)
    {
        this.bucketName = configuration["image_delivery_bucket_name"]!;
        this.domain = configuration["image_delivery_domain"]!;
    }

    public string GetUserIconUrl(string userId) => $"https://{this.domain}/users/{userId}/icon";

    public async Task<string> UploadUserIconAsync(string userId, Stream imageStream, string contentType)
    {
        var key = $"users/{userId}/icon";

        var request = new PutObjectRequest
        {
            BucketName = this.bucketName,
            Key = key,
            InputStream = imageStream,
            ContentType = contentType,
        };

        await this.s3Client.Value.PutObjectAsync(request);

        return GetUserIconUrl(userId);
    }

    public async Task DeleteUserIconAsync(string userId)
    {
        var request = new DeleteObjectRequest
        {
            BucketName = this.bucketName,
            Key = $"users/{userId}/icon",
        };

        await this.s3Client.Value.DeleteObjectAsync(request);
    }

    public async Task<string> UploadArticleImageAsync(string userId, string imageId, Stream imageStream, string contentType)
    {
        var key = $"articles/images/{userId}/{imageId}";

        var request = new PutObjectRequest
        {
            BucketName = this.bucketName,
            Key = key,
            InputStream = imageStream,
            ContentType = contentType,
        };

        await this.s3Client.Value.PutObjectAsync(request);

        return $"https://{this.domain}/{key}";
    }
}
