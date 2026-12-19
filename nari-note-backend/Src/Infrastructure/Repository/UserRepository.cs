using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Infrastructure.Database;

namespace NariNoteBackend.Infrastructure.Repository;

public class UserRepository : IUserRepository
{
    readonly NariNoteDbContext context;
    
    public UserRepository(NariNoteDbContext context)
    {
        this.context = context;
    }

    public async Task<User?> FindByIdAsync(UserId id)
    {
        return await this.context.Users.FindAsync(id);
    }

    public async Task<User?> FindForAuthenticationAsync(UserId id)
    {
        return await this.context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
    }

    public async Task<User> FindForceByIdAsync(UserId id)
    {
        var user = await FindByIdAsync(id);
        if (user == null) throw new KeyNotFoundException($"User with ID {id} not found");

        return user;
    }

    public async Task<User> UpdateAsync(User entity)
    {
        this.context.Users.Update(entity);
        await this.context.SaveChangesAsync();
        return entity;
    }

    public async Task DeleteAsync(UserId id)
    {
        var user = await this.context.Users.FindAsync(id);
        if (user != null)
        {
            this.context.Users.Remove(user);
            await this.context.SaveChangesAsync();
        }
    }

    public async Task<User?> FindByEmailAsync(string email)
    {
        var normalizedEmail = User.NormalizeEmail(email);

        // lower("Email") の一意インデックスを利用して大文字小文字を区別せずに照合する
        return await this.context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);
    }

    public async Task<User?> FindByUsernameOrEmailAsync(string usernameOrEmail)
    {
        var normalizedEmail = User.NormalizeEmail(usernameOrEmail);

        return await this.context.Users
            .FirstOrDefaultAsync(u => u.Name == usernameOrEmail || u.Email.ToLower() == normalizedEmail);
    }

    public async Task<bool> ExistsByNameAsync(string name, UserId? excludeUserId = null)
    {
        return await this.context.Users.AnyAsync(u => u.Name == name && (excludeUserId == null || u.Id != excludeUserId));
    }

    public async Task<int> DeleteStaleUnverifiedAsync(DateTime createdBefore, DateTime now)
    {
        // 条件の判定と削除を 1 つの DELETE で行い、判定後に認証されたユーザーを削除しないようにする
        // 確認トークン等の関連データは Cascade で削除される
        return await this.context.Users
            .Where(u => !u.IsEmailVerified
                        && u.CreatedAt < createdBefore
                        && !u.EmailVerifications.Any(ev => !ev.IsUsed && ev.ExpiresAt >= now))
            .ExecuteDeleteAsync();
    }

    public async Task<User> CreateAsync(User user)
    {
        this.context.Users.Add(user);
        await this.context.SaveChangesAsync();
        return user;
    }
}
