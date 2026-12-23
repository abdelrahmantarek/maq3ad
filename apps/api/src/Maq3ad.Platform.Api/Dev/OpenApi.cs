using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.OpenApi;

namespace Maq3ad.Platform.Api.Dev;

/// <summary>
/// A machine-readable description of each surface at <c>/api/dev/openapi/{surface}.json</c>. Development
/// only. <c>docs/api-contract.md</c> stays the reference; this shows what the code really does.
/// </summary>
internal static class OpenApi
{
    private const string Pattern = Surfaces.DevPath + "/openapi/{documentName}.json";

    public static IServiceCollection AddOpenApiDocuments(this IServiceCollection services, IHostEnvironment environment)
    {
        if (!environment.IsDevelopment())
        {
            return services;
        }

        services.AddEndpointsApiExplorer();
        return services.AddSwaggerGen(documents =>
        {
            documents.SwaggerDoc(Surfaces.App, new OpenApiInfo { Title = "Maq3ad customers", Version = "v1" });
            documents.SwaggerDoc(Surfaces.Panel, new OpenApiInfo { Title = "Maq3ad staff", Version = "v1" });
            documents.DocInclusionPredicate((surface, endpoint) =>
                endpoint.RelativePath?.StartsWith($"api/{surface}/", StringComparison.Ordinal) == true);
            // Two domains may use the same short name for different records.
            documents.CustomSchemaIds(type => type.ToString().Replace("Maq3ad.Platform.Api.", "", StringComparison.Ordinal).Replace('+', '.'));
            documents.SupportNonNullableReferenceTypes();
            documents.NonNullableReferenceTypesAsRequired();
            // Written as the plain value, see OptionalConverterFactory.
            documents.MapType<Optional<string?>>(() => new OpenApiSchema { Type = JsonSchemaType.String | JsonSchemaType.Null });
            documents.MapType<Optional<bool?>>(() => new OpenApiSchema { Type = JsonSchemaType.Boolean | JsonSchemaType.Null });
            documents.MapType<Optional<int?>>(() => new OpenApiSchema { Type = JsonSchemaType.Integer | JsonSchemaType.Null });
        });
    }

    public static void MapOpenApiDocuments(this WebApplication app)
    {
        if (app.Environment.IsDevelopment())
        {
            app.MapSwagger(Pattern).AllowAnonymous();
        }
    }
}
