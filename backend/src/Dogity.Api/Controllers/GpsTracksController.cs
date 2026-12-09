using Dogity.Application.Tracking;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

[Route("api/gps-tracks")]
public class GpsTracksController(IGpsTrackService gpsTrackService) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<GpsTrackDto>>> GetByTrainingSession([FromQuery] Guid trainingSessionId, CancellationToken ct)
    {
        var result = await gpsTrackService.GetByTrainingSessionAsync(CurrentUserId, trainingSessionId, ct);
        return FromResult(result);
    }

    [HttpPost]
    public async Task<ActionResult<GpsTrackDto>> Create(CreateGpsTrackRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.CreateAsync(CurrentUserId, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPost("{id:guid}/walk-runs")]
    public async Task<ActionResult<GpsWalkRunDto>> AddWalkRun(Guid id, CreateGpsWalkRunRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.AddWalkRunAsync(CurrentUserId, id, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPut("{id:guid}/walk-runs/{runId:guid}")]
    public async Task<ActionResult<GpsWalkRunAngabenDto>> UpdateWalkRun(Guid id, Guid runId, UpdateGpsWalkRunRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateWalkRunAsync(CurrentUserId, id, runId, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPut("{id:guid}/trail")]
    public async Task<ActionResult<GpsTrackAngabenDto>> UpdateTrail(Guid id, UpdateGpsTrailRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateTrailAsync(CurrentUserId, id, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPut("{id:guid}/verdeckt")]
    public async Task<ActionResult<GpsTrackAngabenDto>> UpdateVerdeckt(Guid id, UpdateGpsVerdecktRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateVerdecktAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/walk-runs/{runId:guid}/points")]
    public async Task<ActionResult<GpsWalkRunDto>> ReplaceWalkRunPoints(Guid id, Guid runId, ReplaceGpsWalkRunPointsRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.ReplaceWalkRunPointsAsync(CurrentUserId, id, runId, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPut("{id:guid}/walk-runs/{runId:guid}/trail")]
    public async Task<ActionResult<GpsWalkRunAngabenDto>> UpdateTrailRun(Guid id, Guid runId, UpdateGpsTrailRunRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateTrailRunAsync(CurrentUserId, id, runId, request, ct);
        return FromResultAlsBadRequest(result);
    }

    [HttpPut("{id:guid}/markers/{pointId:guid}")]
    public async Task<ActionResult<GpsPointDto>> UpdateMarker(Guid id, Guid pointId, UpdateGpsMarkerRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateMarkerAsync(CurrentUserId, id, pointId, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/markers/{pointId:guid}")]
    public async Task<IActionResult> DeleteMarker(Guid id, Guid pointId, CancellationToken ct)
    {
        var result = await gpsTrackService.DeleteMarkerAsync(CurrentUserId, id, pointId, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/walk-runs/{runId:guid}/articles")]
    public async Task<ActionResult<GpsWalkRunDto>> UpdateWalkRunArticles(Guid id, Guid runId, IReadOnlyList<UpdateGpsWalkRunArticleRequest> request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateWalkRunArticlesAsync(CurrentUserId, id, runId, request, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/stats")]
    public async Task<ActionResult<GpsTrackAngabenDto>> UpdateStats(Guid id, UpdateGpsTrackStatsRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdateStatsAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/pruefungsstufe")]
    public async Task<ActionResult<GpsTrackAngabenDto>> UpdatePruefungsstufe(Guid id, UpdateGpsPruefungsstufeRequest request, CancellationToken ct)
    {
        var result = await gpsTrackService.UpdatePruefungsstufeAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/walk-runs/{runId:guid}/evaluate")]
    public async Task<ActionResult<GpsWalkRunDto>> EvaluateWalkRun(Guid id, Guid runId, CancellationToken ct)
    {
        var result = await gpsTrackService.EvaluateWalkRunAsync(CurrentUserId, id, runId, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/weather")]
    public async Task<ActionResult<GpsTrackDto>> RefreshWeather(Guid id, CancellationToken ct)
    {
        var result = await gpsTrackService.RefreshWeatherAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await gpsTrackService.DeleteAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }
}
