using System.Text;
using Maq3ad.Platform.Api.Matches;

namespace Maq3ad.Platform.Api.Tests.Matches;

internal static class TestLayouts
{
    /// <summary>The committed layout the 3D client builds its seats from.</summary>
    public static StadiumLayout GrandOasis { get; } = StadiumLayout.Parse(ReadCommitted("grand-oasis"));

    /// <summary>Two blocks of two rows: seats 0-9 in category 1 and seats 10-19 in category 2.</summary>
    public static StadiumLayout Small { get; } = StadiumLayout.Parse(Encoding.UTF8.GetBytes("""
        {"key":"small","version":"1","seatCount":20,"blocks":[
          {"index":0,"label":"A","tier":1,"category":1,"seatStart":0,"seatCount":10,"rows":[[1,0,4],[2,4,6]]},
          {"index":1,"label":"B","tier":1,"category":2,"seatStart":10,"seatCount":10,"rows":[[1,10,5],[2,15,5]]}]}
        """));

    /// <summary>A stadium from the panel's builder, and the design it was made with.</summary>
    public static (byte[] Document, string Design) Built(string key) =>
        (ReadCommitted(key), File.ReadAllText(InSeatmap("layouts", key + ".design.json")));

    private static byte[] ReadCommitted(string key) => File.ReadAllBytes(InSeatmap("layouts", key + ".json"));

    /// <summary>The path of a file or folder of <c>packages/seatmap</c>, which shares its examples with the server.</summary>
    public static string InSeatmap(params string[] path)
    {
        for (var folder = new DirectoryInfo(AppContext.BaseDirectory); folder is not null; folder = folder.Parent)
        {
            var found = Path.Combine([folder.FullName, "packages", "seatmap", .. path]);
            if (Path.Exists(found))
            {
                return found;
            }
        }

        throw new FileNotFoundException($"{string.Join('/', path)} is not in the repository.");
    }
}
