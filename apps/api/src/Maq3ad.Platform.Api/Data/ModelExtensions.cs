using System.Linq.Expressions;
using Maq3ad.Platform.Api.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Maq3ad.Platform.Api.Data;

public static class ModelExtensions
{
    /// <summary>
    /// Maps a <see cref="Localized"/> to two columns: <c>Name</c> becomes <c>NameAr</c> and <c>NameEn</c>.
    /// </summary>
    public static EntityTypeBuilder<TEntity> HasLocalized<TEntity>(
        this EntityTypeBuilder<TEntity> entity,
        Expression<Func<TEntity, Localized?>> property,
        int maxLength,
        bool required = true)
        where TEntity : class
    {
        var name = ((MemberExpression)property.Body).Member.Name;
        entity.ComplexProperty(property, text =>
        {
            text.IsRequired(required);
            text.Property(value => value!.Ar).HasColumnName($"{name}Ar").HasMaxLength(maxLength);
            text.Property(value => value!.En).HasColumnName($"{name}En").HasMaxLength(maxLength);
        });
        return entity;
    }
}
