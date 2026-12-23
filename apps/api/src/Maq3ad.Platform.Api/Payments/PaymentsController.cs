using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Payments;

[Route("payments")]
public sealed class PaymentsController(DemoPaymentProvider demo, ICurrentUser current) : AppApiController
{
    [HttpPost("{id:guid}/demo")]
    public async Task<ActionResult<DemoPaymentResponse>> PayDemo(
        Guid id, DemoPaymentRequest request, CancellationToken cancellationToken) =>
        Respond(await demo.PayAsync(current.RequiredId, id, request, cancellationToken));
}
