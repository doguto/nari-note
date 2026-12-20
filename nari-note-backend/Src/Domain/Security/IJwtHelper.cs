using NariNoteBackend.Domain.Entity;

namespace NariNoteBackend.Domain.Security;

public interface IJwtHelper
{
    int GetExpiration();
    string GenerateToken(User user);
    AuthTokenClaims? ValidateToken(string token);
}
