using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The signed-in customer's bookings.</summary>
[Route("pitch-bookings")]
public sealed class PitchBookingsController(PitchBookingsService bookings, ICurrentUser current) : AppApiController
{
    [HttpPost]
    public async Task<ActionResult<PitchBookingView>> Hold(CreatePitchBookingRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await bookings.HoldAsync(current.RequiredId, request, cancellationToken));

    [HttpGet]
    public async Task<ActionResult<Paged<PitchBookingView>>> List(int? page, int? pageSize, CancellationToken cancellationToken) =>
        Ok(await bookings.ListAsync(current.RequiredId, new PageRequest(page, pageSize), cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PitchBookingView>> Find(Guid id, CancellationToken cancellationToken) =>
        Respond(await bookings.FindAsync(current.RequiredId, id, cancellationToken));

    /// <summary>
    /// The booking's reference as a QR code, for its owner only: read at the pitch, it is what the
    /// search of the staff panel finds the booking by.
    /// </summary>
    [HttpGet("{id:guid}/qr.svg")]
    [ProducesResponseType(typeof(string), StatusCodes.Status200OK, "image/svg+xml")]
    public async Task<ActionResult> Qr(Guid id, CancellationToken cancellationToken)
    {
        if (await bookings.ReferenceAsync(current.RequiredId, id, cancellationToken) is not { } reference)
        {
            return Fail(CommonErrors.NotFound);
        }

        Response.Headers.CacheControl = "private, no-store";
        return Content(QrPicture.Svg(reference), QrPicture.ContentType);
    }

    [HttpPost("{id:guid}/checkout")]
    public async Task<ActionResult<PitchBookingView>> Checkout(Guid id, PitchCheckoutRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.CheckoutAsync(current.RequiredId, id, request, HttpContext.Language(), cancellationToken));

    [HttpPost("{id:guid}/cancel")]
    public async Task<ActionResult<PitchBookingView>> Cancel(Guid id, CancelBookingRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.CancelAsync(current.RequiredId, id, request, cancellationToken));

    [HttpPost("{id:guid}/accept-change")]
    public async Task<ActionResult<PitchBookingView>> AcceptChange(Guid id, AcceptChangeRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.AcceptChangeAsync(current.RequiredId, id, request, cancellationToken));

    [HttpPost("{id:guid}/reschedule")]
    public async Task<ActionResult<PitchBookingView>> Reschedule(Guid id, RescheduleRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.RescheduleAsync(current.RequiredId, id, request, cancellationToken));
}
