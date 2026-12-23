using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Panel;

[Route("customers")]
[Authorize(Policy = Policies.Admin)]
public sealed class CustomersController(CustomersService customers) : PanelApiController
{
    /// <summary>A POST, so that names, phones and addresses stay out of URLs and logs (AD-2).</summary>
    [HttpPost("search")]
    public Task<Paged<PanelCustomer>> Search(CustomerSearchRequest request, CancellationToken cancellationToken) =>
        customers.SearchAsync(request, cancellationToken);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PanelCustomerDetail>> Get(Guid id, CancellationToken cancellationToken) =>
        Respond(await customers.GetAsync(id, cancellationToken));

    [HttpPost("{id:guid}/reveal")]
    public async Task<ActionResult<CustomerContactRevealed>> Reveal(Guid id, CancellationToken cancellationToken) =>
        Respond(await customers.RevealAsync(id, cancellationToken));

    [HttpPost("{id:guid}/export")]
    public async Task<ActionResult<IReadOnlyDictionary<string, object?>>> Export(Guid id, CancellationToken cancellationToken) =>
        Respond(await customers.ExportAsync(id, cancellationToken));

    [HttpPost("{id:guid}/erase")]
    public async Task<ActionResult> Erase(Guid id, CustomerEraseRequest request, CancellationToken cancellationToken) =>
        Respond(await customers.EraseAsync(id, request, cancellationToken));
}
