using System.Security.Cryptography;
using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Panel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Maq3ad.Platform.Api.Pitches;

/// <summary>The staff's pitch calendar, bookings and blocks.</summary>
public sealed class PitchesPanelController(PitchesPanelCalendar calendar, PitchesPanelBookings bookings) : PanelApiController
{
    /// <summary>Polled while the calendar is open: answers 304 as long as nothing on the screen has changed.</summary>
    [HttpGet("calendar")]
    [ProducesResponseType<PanelCalendar>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    public async Task<ActionResult<PanelCalendar>> Calendar(
        DateOnly? from, Guid? facilityId, Guid? pitchId, CancellationToken cancellationToken, int days = 1, bool includeEnded = false)
    {
        var result = await calendar.CalendarAsync(from, days, facilityId, pitchId, includeEnded, cancellationToken);
        if (result.Failed)
        {
            return Fail(result.Error);
        }

        // The clock moves on with every request and is not a change.
        var content = JsonSerializer.SerializeToUtf8Bytes(result.Value with { ServerTime = default }, Json.Options);
        return ClientHas(Convert.ToHexStringLower(SHA256.HashData(content).AsSpan(0, 16)))
            ? StatusCode(StatusCodes.Status304NotModified)
            : Ok(result.Value);
    }

    [HttpGet("calendar/month")]
    public async Task<ActionResult<PanelMonth>> Month(
        string? month, Guid? facilityId, Guid? pitchId, CancellationToken cancellationToken) =>
        Respond(await calendar.MonthAsync(month, facilityId, pitchId, cancellationToken));

    [HttpPost("pitch-bookings/search")]
    public async Task<ActionResult<Paged<PanelBookingEvent>>> Search(PanelBookingSearch search, CancellationToken cancellationToken) =>
        Respond(await calendar.SearchAsync(search, cancellationToken));

    [HttpGet("pitch-bookings/{id:guid}")]
    public async Task<ActionResult<PanelBooking>> Find(Guid id, CancellationToken cancellationToken) =>
        Respond(await bookings.FindAsync(id, cancellationToken));

    [HttpPost("pitch-bookings")]
    public async Task<ActionResult<PanelBooking>> Create(PanelCreateBookingRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await bookings.CreateAsync(request, HttpContext.Language(), cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/move")]
    public async Task<ActionResult<PanelBooking>> Move(Guid id, PanelMoveRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.MoveAsync(id, request, cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/cancel")]
    public async Task<ActionResult<PanelBooking>> Cancel(Guid id, PanelCancelRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.CancelAsync(id, request, cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/mark-paid")]
    public async Task<ActionResult<PanelBooking>> MarkPaid(Guid id, VersionedRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.MarkPaidAsync(id, request, cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/complete")]
    public async Task<ActionResult<PanelBooking>> Complete(Guid id, VersionedRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.RecordAttendanceAsync(id, attended: true, request, cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/no-show")]
    public async Task<ActionResult<PanelBooking>> NoShow(Guid id, VersionedRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.RecordAttendanceAsync(id, attended: false, request, cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/reveal-phone")]
    public async Task<ActionResult<RevealedPhone>> RevealPhone(Guid id, CancellationToken cancellationToken) =>
        Respond(await bookings.RevealPhoneAsync(id, cancellationToken));

    [HttpPatch("pitch-bookings/{id:guid}/contact")]
    public async Task<ActionResult<PanelBooking>> CorrectContact(
        Guid id, PanelContactCorrection request, CancellationToken cancellationToken) =>
        Respond(await bookings.CorrectContactAsync(id, request, HttpContext.Language(), cancellationToken));

    [HttpPost("pitch-bookings/{id:guid}/erase-contact")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelBooking>> EraseContact(
        Guid id, CustomerEraseRequest request, CancellationToken cancellationToken) =>
        Respond(await bookings.EraseContactAsync(id, request, cancellationToken));

    [HttpPost("pitch-blocks")]
    public async Task<ActionResult<PanelBlock>> Block(PanelBlockRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await bookings.BlockAsync(request, cancellationToken));

    [HttpDelete("pitch-blocks/{id:guid}")]
    public async Task<ActionResult> Unblock(Guid id, CancellationToken cancellationToken) =>
        Respond(await bookings.UnblockAsync(id, cancellationToken));
}

/// <summary>The pitches themselves, and how well they are used.</summary>
public sealed class PitchesPanelCatalogueController(PitchesPanelCatalogue catalogue, PitchesPanelCalendar calendar) : PanelApiController
{
    [HttpGet("pitches")]
    public async Task<ActionResult<IReadOnlyList<PanelPitch>>> List(CancellationToken cancellationToken) =>
        Ok(await catalogue.ListAsync(cancellationToken));

    [HttpPost("pitches")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelPitch>> Create(NewPitchRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await catalogue.CreateAsync(request, cancellationToken));

    /// <summary>Prices and opening hours are the business's terms, like the matches; the desk only sells by them.</summary>
    [HttpPatch("pitches/{id:guid}")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<PanelPitch>> Update(Guid id, PanelPitchUpdate update, CancellationToken cancellationToken) =>
        Respond(await catalogue.UpdateAsync(id, update, cancellationToken));

    [HttpGet("pitches/overview")]
    public async Task<ActionResult<PitchesOverview>> Overview(CancellationToken cancellationToken, int days = 30) =>
        Respond(await calendar.OverviewAsync(days, cancellationToken));
}

/// <summary>The areas, and the facilities the pitches are in.</summary>
public sealed class PitchesPanelPlacesController(PitchesPanelPlaces places) : PanelApiController
{
    [HttpGet("areas")]
    public async Task<ActionResult<IReadOnlyList<AreaView>>> Areas(CancellationToken cancellationToken) =>
        Ok(await places.AreasAsync(cancellationToken));

    [HttpPost("areas")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<AreaView>> CreateArea(NewAreaRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await places.CreateAreaAsync(request, cancellationToken));

    [HttpPatch("areas/{id:guid}")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<AreaView>> UpdateArea(Guid id, AreaChanges changes, CancellationToken cancellationToken) =>
        Respond(await places.UpdateAreaAsync(id, changes, cancellationToken));

    [HttpGet("facilities")]
    public async Task<ActionResult<IReadOnlyList<FacilityView>>> Facilities(CancellationToken cancellationToken) =>
        Ok(await places.FacilitiesAsync(cancellationToken));

    [HttpPost("facilities")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<FacilityView>> CreateFacility(NewFacilityRequest request, CancellationToken cancellationToken) =>
        RespondCreated(await places.CreateFacilityAsync(request, cancellationToken));

    [HttpPatch("facilities/{id:guid}")]
    [Authorize(Policy = Policies.Admin)]
    public async Task<ActionResult<FacilityView>> UpdateFacility(Guid id, FacilityChanges changes, CancellationToken cancellationToken) =>
        Respond(await places.UpdateFacilityAsync(id, changes, cancellationToken));
}
