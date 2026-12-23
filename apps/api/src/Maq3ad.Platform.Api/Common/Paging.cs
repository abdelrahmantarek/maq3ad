using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Common;

public sealed record Paged<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize)
{
    public Paged<TOther> Map<TOther>(Func<T, TOther> map) => new([.. Items.Select(map)], Total, Page, PageSize);
}

/// <summary>A requested page: starts at 1, 20 rows by default, 100 at most. Out-of-range values are clamped.</summary>
public readonly record struct PageRequest
{
    public const int DefaultSize = 20;
    public const int MaxSize = 100;
    private const int MaxPage = 1_000_000;

    public PageRequest(int? page, int? pageSize)
    {
        Page = Math.Clamp(page ?? 1, 1, MaxPage);
        PageSize = Math.Clamp(pageSize ?? DefaultSize, 1, MaxSize);
    }

    public int Page { get; }

    public int PageSize { get; }

    public int Skip => (Page - 1) * PageSize;
}

public static class PagingExtensions
{
    /// <summary>Counts and reads one page. The query must already be ordered by something unique.</summary>
    public static async Task<Paged<T>> ToPagedAsync<T>(this IQueryable<T> query, PageRequest page, CancellationToken cancellationToken)
    {
        var total = await query.CountAsync(cancellationToken);
        var items = total <= page.Skip
            ? []
            : await query.Skip(page.Skip).Take(page.PageSize).ToListAsync(cancellationToken);
        return new Paged<T>(items, total, page.Page, page.PageSize);
    }

    public static Paged<T> ToPaged<T>(this IReadOnlyCollection<T> all, PageRequest page) =>
        new([.. all.Skip(page.Skip).Take(page.PageSize)], all.Count, page.Page, page.PageSize);
}
