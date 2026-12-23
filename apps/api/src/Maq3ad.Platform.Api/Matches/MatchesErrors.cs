using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Matches;

public static class MatchesErrors
{
    public static readonly ErrorDef NotEditable = new("match_not_editable", 409,
        "لا يمكن تعديل هذه المباراة لأنها أُلغيت أو انتهت.",
        "This match was cancelled or has finished and can no longer be changed.");

    public static readonly ErrorDef StadiumBusy = new("stadium_busy", 409,
        "توجد مباراة أخرى في الملعب نفسه في هذا الموعد.",
        "The stadium already has another match at that time.");
}
