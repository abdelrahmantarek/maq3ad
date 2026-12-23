using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;

namespace Maq3ad.Platform.Api.Http;

/// <summary>
/// Makes the framework's own validation answer in the contract's shape. Attributes on request
/// records carry a code instead of a text; the text comes from <see cref="FieldErrors"/>.
/// </summary>
internal sealed class ValidationCodes : IValidationMetadataProvider
{
    public void CreateValidationMetadata(ValidationMetadataProviderContext context)
    {
        foreach (var attribute in context.ValidationMetadata.ValidatorMetadata.OfType<ValidationAttribute>())
        {
            attribute.ErrorMessage = attribute switch
            {
                RequiredAttribute => FieldErrors.Required.Code,
                StringLengthAttribute or MaxLengthAttribute or LengthAttribute => FieldErrors.TooLong.Code,
                MinLengthAttribute => FieldErrors.TooShort.Code,
                RangeAttribute => FieldErrors.OutOfRange.Code,
                EmailAddressAttribute => FieldErrors.InvalidEmail.Code,
                _ => attribute.ErrorMessage ?? FieldErrors.Invalid.Code,
            };
        }
    }
}

internal static class InputValidation
{
    public static IActionResult Respond(ActionContext context)
    {
        var fields = context.ModelState
            .Where(entry => entry.Value?.ValidationState == ModelValidationState.Invalid)
            .SelectMany(entry => entry.Value!.Errors.Take(1).Select(error =>
                new FieldError(Path(entry.Key), FieldErrors.FromCode(error.ErrorMessage))))
            .ToList();
        // A body that cannot be read also reports the parameter itself as missing; the reason is enough.
        if (fields.Any(field => field.Def != FieldErrors.Required))
        {
            var parameters = context.ActionDescriptor.Parameters.Select(parameter => parameter.Name).ToHashSet();
            fields.RemoveAll(field => field.Def == FieldErrors.Required && parameters.Contains(field.Field));
        }

        return ProblemWriter.Result(context.HttpContext, new Error(CommonErrors.ValidationFailed, Fields: fields));
    }

    /// <summary><c>$.contact.phone</c> and <c>Contact.Phone</c> both become <c>contact.phone</c>.</summary>
    private static string Path(string key)
    {
        var path = key.StartsWith("$.", StringComparison.Ordinal) ? key[2..] : key.TrimStart('$');
        return string.Join('.', path.Split('.').Select(JsonNamingPolicy.CamelCase.ConvertName));
    }
}
