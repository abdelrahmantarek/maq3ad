using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Panel;

[Route("staff")]
[Authorize(Policy = Policies.Admin)]
public sealed class StaffController(StaffService staff) : PanelApiController
{
    [HttpGet]
    public Task<IReadOnlyList<PanelStaff>> List(CancellationToken cancellationToken) => staff.ListAsync(cancellationToken);

    [HttpPost]
    public async Task<ActionResult<StaffCreated>> Create(StaffCreateRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await staff.CreateAsync(request, cancellationToken));

    [HttpPatch("{id:guid}")]
    public async Task<ActionResult<PanelStaff>> Update(Guid id, StaffUpdateRequest request, CancellationToken cancellationToken) =>
        Respond(await staff.UpdateAsync(id, request, cancellationToken));
}
