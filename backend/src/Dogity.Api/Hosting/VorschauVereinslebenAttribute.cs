using Dogity.Application.Common;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Dogity.Api.Hosting;

/// <summary>
/// Hinter dem Vorschau-Schalter "Vereinsleben": Ist er aus, antwortet der Endpunkt mit 404 - als gäbe es ihn
/// nicht (wie die verdeckte Verweigerung im Rest des Projekts). Am Endpunkt oder am Controller anbringen.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class VorschauVereinslebenAttribute : ActionFilterAttribute
{
    public override void OnActionExecuting(ActionExecutingContext context)
    {
        if (!context.HttpContext.RequestServices.GetRequiredService<Vorschau>().Vereinsleben)
            context.Result = new NotFoundResult();
    }
}
