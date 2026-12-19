using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Domain.Security;

public record AuthTokenClaims(UserId UserId, string UserName, string? SecurityStamp);
