using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Ticketing;

[Route("matches/{matchId:guid}")]
public sealed class SeatsController(SeatMapService seats, HoldsService holds, ICurrentUser current) : AppApiController
{
    /// <summary>Which seats can still be had. Public; a customer also sees their own.</summary>
    [HttpGet("seats")]
    [AllowAnonymous]
    [ProducesResponseType<SeatMapState>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    public async Task<ActionResult<SeatMapState>> Seats(Guid matchId, CancellationToken cancellationToken)
    {
        if (await seats.FindAsync(matchId, current.Id, cancellationToken) is not { } view)
        {
            return Fail(CommonErrors.NotFound);
        }

        Response.Headers.Vary = "Cookie";
        return ClientHas(view.Version) ? StatusCode(StatusCodes.Status304NotModified) : view.ToState();
    }

    [HttpGet("hold")]
    public async Task<ActionResult<TicketHold>> Hold(Guid matchId, CancellationToken cancellationToken) =>
        Respond(await holds.FindAsync(matchId, current.RequiredId, cancellationToken));

    [HttpPut("hold")]
    public async Task<ActionResult<TicketHold>> SetHold(
        Guid matchId, HoldRequest request, CancellationToken cancellationToken) => request.Seats is null
        ? Fail(InputChecks.Fail("seats", FieldErrors.Required))
        : Respond(await holds.SetAsync(matchId, current.RequiredId, request.Seats, cancellationToken));

    [HttpDelete("hold")]
    public async Task<ActionResult> ReleaseHold(Guid matchId, CancellationToken cancellationToken) =>
        Respond(await holds.ReleaseAsync(matchId, current.RequiredId, cancellationToken));

    private ActionResult<TicketHold> Respond(Result<TicketHold?> hold) =>
        hold.Failed ? Fail(hold.Error) : hold.Value is null ? NoContent() : hold.Value;
}

[Route("ticket-orders")]
public sealed class TicketOrdersController(TicketOrdersService orders, OrderDescriptions descriptions, ICurrentUser current)
    : AppApiController
{
    [HttpPost]
    [ProducesResponseType<TicketOrderInfo>(StatusCodes.Status201Created)]
    public async Task<ActionResult<TicketOrderInfo>> Create(CreateOrderRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await orders.CreateAsync(current.RequiredId, HttpContext.Language(), request, cancellationToken));

    [HttpGet]
    public Task<Paged<TicketOrderInfo>> List(int? page, int? pageSize, CancellationToken cancellationToken) =>
        orders.ListAsync(current.RequiredId, new PageRequest(page, pageSize), cancellationToken);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TicketOrderInfo>> Find(Guid id, CancellationToken cancellationToken) =>
        await descriptions.FindAsync(current.RequiredId, id, cancellationToken) is { } order ? order : Fail(CommonErrors.NotFound);

    [HttpPost("{id:guid}/cancel")]
    public async Task<ActionResult<TicketOrderInfo>> Cancel(
        Guid id, CancelOrderRequest request, CancellationToken cancellationToken) =>
        Respond(await orders.CancelAsync(current.RequiredId, id, request, cancellationToken));

    [HttpPost("{id:guid}/accept-change")]
    public async Task<ActionResult<TicketOrderInfo>> AcceptChange(
        Guid id, AcceptChangeRequest request, CancellationToken cancellationToken) =>
        Respond(await orders.AcceptChangeAsync(current.RequiredId, id, request, cancellationToken));
}

[Route("tickets")]
public sealed class TicketsController(TicketOrdersService orders, ICurrentUser current) : AppApiController
{
    /// <summary>The ticket's QR code, for its owner only. It is a way in: no cache may keep it.</summary>
    [HttpGet("{id:guid}/qr.svg")]
    [ProducesResponseType(typeof(string), StatusCodes.Status200OK, "image/svg+xml")]
    public async Task<ActionResult> Qr(Guid id, CancellationToken cancellationToken)
    {
        if (await orders.TokenAsync(current.RequiredId, id, cancellationToken) is not { } token)
        {
            return Fail(CommonErrors.NotFound);
        }

        Response.Headers.CacheControl = "private, no-store";
        return Content(TicketQr.Svg(token), "image/svg+xml; charset=utf-8");
    }
}
