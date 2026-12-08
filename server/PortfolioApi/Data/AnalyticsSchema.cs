using System.Data;
using Microsoft.EntityFrameworkCore;

namespace PortfolioApi.Data;

/// <summary>
/// db.Database.EnsureCreated() НЕ добавляет таблицы в уже существующий portfolio.db.
/// Поэтому таблицы аналитики создаём явно (IF NOT EXISTS). Имена таблиц, колонок и индексов
/// совпадают с тем, что сгенерировал бы EF, так что на свежей базе ничего не дублируется.
/// </summary>
public static class AnalyticsSchema
{
    public static void EnsureCreated(AppDbContext db)
    {
        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "AnalyticsVisits" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_AnalyticsVisits" PRIMARY KEY AUTOINCREMENT,
                "SessionId" TEXT NOT NULL,
                "VisitorHash" TEXT NOT NULL,
                "Timestamp" TEXT NOT NULL,
                "Path" TEXT NOT NULL,
                "Referrer" TEXT NULL,
                "ReferrerHost" TEXT NULL,
                "UserAgent" TEXT NULL,
                "Language" TEXT NULL,
                "Country" TEXT NULL,
                "Region" TEXT NULL,
                "IsBot" INTEGER NOT NULL,
                "BotReason" TEXT NULL,
                "HasInteraction" INTEGER NOT NULL,
                "LastSeenAt" TEXT NULL
            );
            """);

        // Таблица могла быть создана прошлой версией без колонки LastSeenAt: дописываем её.
        // Сначала проверяем, есть ли колонка: так при каждом запуске не возникает ошибка
        // "duplicate column name", которую EF Core записывал бы в лог как fail.
        if (!ColumnExists(db, "AnalyticsVisits", "LastSeenAt"))
        {
            db.Database.ExecuteSqlRaw("""ALTER TABLE "AnalyticsVisits" ADD COLUMN "LastSeenAt" TEXT NULL;""");
        }

        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "AnalyticsEvents" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_AnalyticsEvents" PRIMARY KEY AUTOINCREMENT,
                "VisitId" INTEGER NOT NULL,
                "Timestamp" TEXT NOT NULL,
                "Type" TEXT NOT NULL,
                "ProjectId" TEXT NULL,
                "TimeSpentMs" INTEGER NULL,
                "ContactType" TEXT NULL,
                "Target" TEXT NULL,
                CONSTRAINT "FK_AnalyticsEvents_AnalyticsVisits_VisitId"
                    FOREIGN KEY ("VisitId") REFERENCES "AnalyticsVisits" ("Id") ON DELETE CASCADE
            );
            """);

        db.Database.ExecuteSqlRaw("""CREATE UNIQUE INDEX IF NOT EXISTS "IX_AnalyticsVisits_SessionId" ON "AnalyticsVisits" ("SessionId");""");
        db.Database.ExecuteSqlRaw("""CREATE INDEX IF NOT EXISTS "IX_AnalyticsVisits_Timestamp" ON "AnalyticsVisits" ("Timestamp");""");
        db.Database.ExecuteSqlRaw("""CREATE INDEX IF NOT EXISTS "IX_AnalyticsVisits_VisitorHash" ON "AnalyticsVisits" ("VisitorHash");""");
        db.Database.ExecuteSqlRaw("""CREATE INDEX IF NOT EXISTS "IX_AnalyticsEvents_VisitId" ON "AnalyticsEvents" ("VisitId");""");
        db.Database.ExecuteSqlRaw("""CREATE INDEX IF NOT EXISTS "IX_AnalyticsEvents_Timestamp" ON "AnalyticsEvents" ("Timestamp");""");
        db.Database.ExecuteSqlRaw("""CREATE INDEX IF NOT EXISTS "IX_AnalyticsEvents_Type" ON "AnalyticsEvents" ("Type");""");
    }

    private static bool ColumnExists(AppDbContext db, string table, string column)
    {
        var connection = db.Database.GetDbConnection();
        var wasClosed = connection.State != ConnectionState.Open;
        if (wasClosed) connection.Open();

        try
        {
            using var command = connection.CreateCommand();
            command.CommandText = "SELECT COUNT(*) FROM pragma_table_info($table) WHERE name = $column";

            var pTable = command.CreateParameter();
            pTable.ParameterName = "$table";
            pTable.Value = table;
            command.Parameters.Add(pTable);

            var pColumn = command.CreateParameter();
            pColumn.ParameterName = "$column";
            pColumn.Value = column;
            command.Parameters.Add(pColumn);

            return Convert.ToInt32(command.ExecuteScalar()) > 0;
        }
        finally
        {
            if (wasClosed) connection.Close();
        }
    }
}
