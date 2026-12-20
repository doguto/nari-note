using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Infrastructure.Database;

namespace NariNoteBackend.Infrastructure.Repository;

public class KifuRepository : IKifuRepository
{
    readonly NariNoteDbContext context;

    public KifuRepository(NariNoteDbContext context)
    {
        this.context = context;
    }

    public async Task<Kifu> CreateAsync(Kifu entity)
    {
        this.context.Kifus.Add(entity);
        await this.context.SaveChangesAsync();
        return entity;
    }

    public async Task<Kifu?> FindByIdAsync(KifuId id)
    {
        return await this.context.Kifus.FindAsync(id);
    }

    public async Task<Kifu> FindForceByIdAsync(KifuId id)
    {
        var kifu = await FindByIdAsync(id);
        if (kifu == null) throw new KeyNotFoundException($"棋譜{id}が存在しません");
        return kifu;
    }

    public async Task<Kifu> UpdateAsync(Kifu entity)
    {
        this.context.Kifus.Update(entity);
        await this.context.SaveChangesAsync();
        return entity;
    }

    public async Task DeleteAsync(KifuId id)
    {
        var kifu = await FindByIdAsync(id);
        if (kifu == null) return;

        this.context.Kifus.Remove(kifu);
        await this.context.SaveChangesAsync();
    }

    public async Task ReplaceAllByArticleIdAsync(ArticleId articleId, List<Kifu> kifus)
    {
        var existing = await this.context.Kifus
                                    .Where(k => k.ArticleId == articleId)
                                    .OrderBy(k => k.SortOrder)
                                    .ToListAsync();

        var updateCount = Math.Min(existing.Count, kifus.Count);
        for (var i = 0; i < updateCount; i++)
        {
            existing[i].Name = kifus[i].Name;
            existing[i].KifuText = kifus[i].KifuText;
            existing[i].SortOrder = kifus[i].SortOrder;
        }

        this.context.Kifus.RemoveRange(existing.Skip(kifus.Count));
        this.context.Kifus.AddRange(kifus.Skip(existing.Count));

        await this.context.SaveChangesAsync();
    }
}
