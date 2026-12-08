using Microsoft.EntityFrameworkCore;
using PortfolioApi.Models;

namespace PortfolioApi.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectImage> ProjectImages => Set<ProjectImage>();
    public DbSet<HeroSection> Hero => Set<HeroSection>();
    public DbSet<AboutSection> About => Set<AboutSection>();
    public DbSet<CvEntry> CvEntries => Set<CvEntry>();
    public DbSet<ContactInfo> Contacts => Set<ContactInfo>();
    public DbSet<DocumentRevision> Revisions => Set<DocumentRevision>();
    public DbSet<AnalyticsVisit> AnalyticsVisits => Set<AnalyticsVisit>();
    public DbSet<AnalyticsEvent> AnalyticsEvents => Set<AnalyticsEvent>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<DocumentRevision>().ToTable("DocumentRevisions");

        // Аналитика посещаемости. Те же таблицы и индексы создаёт AnalyticsSchema.EnsureCreated
        mb.Entity<AnalyticsVisit>(e =>
        {
            e.HasIndex(x => x.SessionId).IsUnique();
            e.HasIndex(x => x.Timestamp);
            e.HasIndex(x => x.VisitorHash);
            e.HasMany(x => x.Events)
                .WithOne(x => x.Visit)
                .HasForeignKey(x => x.VisitId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<AnalyticsEvent>(e =>
        {
            e.HasIndex(x => x.Timestamp);
            e.HasIndex(x => x.Type);
        });

        // Localized / SocialLink хранятся как колонки в той же таблице: Type_Pl, Type_En, Type_Uk ...
        mb.Entity<Project>(e =>
        {
            e.ComplexProperty(x => x.Type);
            e.ComplexProperty(x => x.Location);
            e.ComplexProperty(x => x.Alt);
            e.HasMany(x => x.SubImages)
                .WithOne()
                .HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        mb.Entity<HeroSection>(e =>
        {
            e.ComplexProperty(x => x.ImageAlt);
            e.ComplexProperty(x => x.Index);
            e.ComplexProperty(x => x.Eyebrow);
            e.ComplexProperty(x => x.TitleStart);
            e.ComplexProperty(x => x.TitleEm);
            e.ComplexProperty(x => x.Description);
        });

        mb.Entity<AboutSection>(e =>
        {
            e.ComplexProperty(x => x.QuoteStart);
            e.ComplexProperty(x => x.QuoteEm);
            e.ComplexProperty(x => x.Bio);
        });

        mb.Entity<CvEntry>(e =>
        {
            e.ComplexProperty(x => x.Period);
            e.ComplexProperty(x => x.Role);
            e.ComplexProperty(x => x.Place);
        });

        mb.Entity<ContactInfo>(e =>
        {
            e.ComplexProperty(x => x.RoleCity);
            e.ComplexProperty(x => x.Address);
            e.ComplexProperty(x => x.Telegram);
            e.ComplexProperty(x => x.WhatsApp);
            e.ComplexProperty(x => x.Instagram);
            e.ComplexProperty(x => x.Facebook);
            e.ComplexProperty(x => x.LinkedIn);
            e.ComplexProperty(x => x.Behance);
        });
    }
}
