using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Ticketing;

[Route("ticket-orders")]
public sealed class PanelTicketOrdersController(OrdersPanelService orders) : PanelApiController
{
    /// <summary>A POST because names and phone numbers do not belong in addresses and logs.</summary>
    [HttpPost("search")]
    public async Task<ActionResult<Paged<PanelTicketOrder>>> Search(OrderSearch search, CancellationToken cancellationToken) =>
        Respond(await orders.SearchAsync(search, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PanelTicketOrderDetail>> Find(Guid id, CancellationToken cancellationToken) =>
        Respond(await orders.FindAsync(id, cancellationToken));

    [HttpPost("{id:guid}/cancel")]
    public async Task<ActionResult<PanelTicketOrderDetail>> Cancel(
        Guid id, StaffCancelOrderRequest request, CancellationToken cancellationToken) =>
        Respond(await orders.CancelAsync(id, request, cancellationToken));

    [HttpPatch("{id:guid}/contact")]
    public async Task<ActionResult<PanelTicketOrderDetail>> CorrectContact(
        Guid id, CorrectContactRequest request, CancellationToken cancellationToken) =>
        Respond(await orders.CorrectContactAsync(id, request, HttpContext.Language(), cancellationToken));

    [HttpPost("{id:guid}/reveal-phone")]
    public async Task<ActionResult<RevealedPhone>> RevealPhone(Guid id, CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        return Respond(await orders.RevealPhoneAsync(id, cancellationToken));
    }
}

[Route("check-in")]
public sealed class CheckInController(GateService gate) : PanelApiController
{
    /// <summary>Always 200 for a readable request: a refused ticket is an answer, not an error.</summary>
    [HttpPost]
    public async Task<ActionResult<CheckInOutcome>> CheckIn(CheckInRequest request, CancellationToken cancellationToken) =>
        Respond(await gate.CheckInAsync(request, cancellationToken));

    [HttpGet("stats")]
    public async Task<ActionResult<CheckInStats>> Stats(Guid? matchId, CancellationToken cancellationToken) =>
        Respond(await gate.StatsAsync(matchId, cancellationToken));
}
