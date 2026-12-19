using Microsoft.EntityFrameworkCore;
using NariNoteBackend.Domain.Entity;
using NariNoteBackend.Domain.ValueObject;
using NariNoteBackend.Extension;

namespace NariNoteBackend.Infrastructure.Database;

public class NariNoteDbContext : DbContext
{
    readonly TimeProvider timeProvider;

    public NariNoteDbContext(DbContextOptions<NariNoteDbContext> options, TimeProvider timeProvider) : base(options)
    {
        this.timeProvider = timeProvider;
    }

    public DbSet<User> Users { get; set; }
    public DbSet<Article> Articles { get; set; }
    public DbSet<Course> Courses { get; set; }
    public DbSet<Tag> Tags { get; set; }
    public DbSet<ArticleTag> ArticleTags { get; set; }
    public DbSet<Kifu> Kifus { get; set; }
    public DbSet<Like> Likes { get; set; }
    public DbSet<CourseLike> CourseLikes { get; set; }
    public DbSet<Comment> Comments { get; set; }
    public DbSet<Follow> Follows { get; set; }
    public DbSet<Notification> Notifications { get; set; }
    public DbSet<EmailVerification> EmailVerifications { get; set; }
    public DbSet<PasswordResetToken> PasswordResetTokens { get; set; }
    public DbSet<OutboxMessage> OutboxMessages { get; set; }
    public DbSet<Playbook> Playbooks { get; set; }
    public DbSet<PlaybookNode> PlaybookNodes { get; set; }
    public DbSet<PlaybookBoard> PlaybookBoards { get; set; }
    public DbSet<PlaybookBoardTransition> PlaybookBoardTransitions { get; set; }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        SetTimestampsOnAdded();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default
    )
    {
        SetTimestampsOnAdded();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    // 明示的に設定された値（シードデータ等）は上書きしない
    void SetTimestampsOnAdded()
    {
        var now = this.timeProvider.UtcNow();

        foreach (var entry in ChangeTracker.Entries<EntityBase>())
        {
            if (entry.State != EntityState.Added) continue;

            if (entry.Entity.CreatedAt == default) entry.Entity.CreatedAt = now;
            if (entry.Entity.UpdatedAt == default) entry.Entity.UpdatedAt = now;
        }
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Article>(x =>
        {
            x.HasOne(a => a.Author)
             .WithMany(u => u.Articles)
             .HasForeignKey(a => a.AuthorId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(a => a.Course)
             .WithMany(c => c.Articles)
             .HasForeignKey(a => a.CourseId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(a => a.Id)
             .HasValueGenerator<ArticleIdValueGenerator>();

            x.Property(a => a.Id)
             .HasVogenConversion();

            x.Property(a => a.AuthorId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<User>(x =>
        {
            x.Property(u => u.Id)
             .HasValueGenerator<UserIdValueGenerator>();

            x.Property(u => u.Id)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Tag>(x =>
        {
            x.Property(t => t.Id)
             .HasValueGenerator<TagIdValueGenerator>();

            x.Property(t => t.Id)
             .HasVogenConversion();
        });

        modelBuilder.Entity<ArticleTag>(x =>
        {
            x.HasOne(at => at.Article)
             .WithMany(a => a.ArticleTags)
             .HasForeignKey(at => at.ArticleId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(at => at.Tag)
             .WithMany(t => t.ArticleTags)
             .HasForeignKey(at => at.TagId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(at => at.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(at => at.ArticleId)
             .HasVogenConversion();

            x.Property(at => at.TagId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Like>(x =>
        {
            x.HasOne(l => l.User)
             .WithMany(u => u.Likes)
             .HasForeignKey(l => l.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(l => l.Article)
             .WithMany(a => a.Likes)
             .HasForeignKey(l => l.ArticleId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(l => l.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(l => l.UserId)
             .HasVogenConversion();

            x.Property(l => l.ArticleId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Comment>(x =>
        {
            x.HasOne(c => c.User)
             .WithMany(u => u.Comments)
             .HasForeignKey(c => c.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(c => c.Article)
             .WithMany(a => a.Comments)
             .HasForeignKey(c => c.ArticleId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(c => c.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(c => c.UserId)
             .HasVogenConversion();

            x.Property(c => c.ArticleId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Follow>(x =>
        {
            x.HasOne(f => f.Follower)
             .WithMany(u => u.Followings)
             .HasForeignKey(f => f.FollowerId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(f => f.Following)
             .WithMany(u => u.Followers)
             .HasForeignKey(f => f.FollowingId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(f => f.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(f => f.FollowerId)
             .HasVogenConversion();

            x.Property(f => f.FollowingId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Notification>(x =>
        {
            x.HasOne(n => n.User)
             .WithMany(u => u.Notifications)
             .HasForeignKey(n => n.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(n => n.Article)
             .WithMany()
             .HasForeignKey(n => n.ArticleId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(n => n.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(n => n.UserId)
             .HasVogenConversion();

            x.Property(n => n.ArticleId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Course>(x =>
        {
            x.HasOne(c => c.User)
             .WithMany(u => u.Courses)
             .HasForeignKey(c => c.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(c => c.Id)
             .HasValueGenerator<CourseIdValueGenerator>();

            x.Property(c => c.Id)
             .HasVogenConversion();

            x.Property(c => c.UserId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<CourseLike>(x =>
        {
            x.HasOne(cl => cl.User)
             .WithMany(u => u.CourseLikes)
             .HasForeignKey(cl => cl.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(cl => cl.Course)
             .WithMany(c => c.CourseLikes)
             .HasForeignKey(cl => cl.CourseId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(cl => cl.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(cl => cl.UserId)
             .HasVogenConversion();

            x.Property(cl => cl.CourseId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<EmailVerification>(x =>
        {
            x.HasOne(ev => ev.User)
             .WithMany(u => u.EmailVerifications)
             .HasForeignKey(ev => ev.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(ev => ev.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(ev => ev.UserId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<PasswordResetToken>(x =>
        {
            x.HasOne(prt => prt.User)
             .WithMany()
             .HasForeignKey(prt => prt.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(prt => prt.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(prt => prt.UserId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Kifu>(x =>
        {
            x.HasOne(k => k.Article)
             .WithMany(a => a.Kifus)
             .HasForeignKey(k => k.ArticleId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(k => k.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(k => k.ArticleId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<Playbook>(x =>
        {
            x.HasOne(b => b.User)
             .WithMany()
             .HasForeignKey(b => b.UserId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(b => b.Id)
             .HasValueGenerator<PlaybookIdValueGenerator>();

            x.Property(b => b.Id)
             .HasVogenConversion();

            x.Property(b => b.UserId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<PlaybookNode>(x =>
        {
            x.Property(n => n.Size).HasConversion<string>();

            x.HasOne(n => n.Playbook)
             .WithMany(b => b.Nodes)
             .HasForeignKey(n => n.PlaybookId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(n => n.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(n => n.PlaybookId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<PlaybookBoard>(x =>
        {
            x.HasOne(b => b.Playbook)
             .WithMany(p => p.Boards)
             .HasForeignKey(b => b.PlaybookId)
             .OnDelete(DeleteBehavior.Cascade);

            // 定跡の削除時は局面とノードが同じ文で消えるため、DB 側は文末に検査される NO ACTION にする
            x.HasOne(b => b.Node)
             .WithMany(n => n.Boards)
             .HasForeignKey(b => b.NodeId)
             .OnDelete(DeleteBehavior.ClientSetNull);

            x.Property(b => b.Id)
             .HasValueGenerator<PlaybookBoardIdValueGenerator>();

            x.Property(b => b.Id)
             .HasVogenConversion();

            x.Property(b => b.PlaybookId)
             .HasVogenConversion();
        });

        modelBuilder.Entity<PlaybookBoardTransition>(x =>
        {
            x.HasOne(t => t.Playbook)
             .WithMany(p => p.Transitions)
             .HasForeignKey(t => t.PlaybookId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(t => t.FromBoard)
             .WithMany()
             .HasForeignKey(t => t.FromBoardId)
             .OnDelete(DeleteBehavior.Cascade);

            x.HasOne(t => t.ToBoard)
             .WithMany()
             .HasForeignKey(t => t.ToBoardId)
             .OnDelete(DeleteBehavior.Cascade);

            x.Property(t => t.Id)
             .HasVogenConversion()
             .ValueGeneratedOnAdd()
             .UseIdentityByDefaultColumn();

            x.Property(t => t.PlaybookId)
             .HasVogenConversion();

            x.Property(t => t.FromBoardId)
             .HasVogenConversion();

            x.Property(t => t.ToBoardId)
             .HasVogenConversion();
        });
    }
}
