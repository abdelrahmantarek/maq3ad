using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Tests.Matches;

/// <summary>Stadiums as the panel's builder sends them, as JSON so that tests can break them anywhere.</summary>
internal static partial class TestDrafts
{
    /// <summary>One straight stand of two blocks with three rows each: 2 × 3 × 17 seats.</summary>
    public static JsonObject Single() => Parse("""
        {
          "shape": {
            "kind": "stands", "seatWidth": 0.5, "aisle": 1.2,
            "tiers": [{ "id": 1, "rows": 3, "innerOffset": 0, "baseY": 1.2, "rowDepth": 0.85, "rowRise": 0.4 }],
            "stands": [{ "id": "n", "edge": { "type": "line", "x": 0, "z": -42, "nx": 0, "nz": -1, "length": 20 }, "blocks": [2] }]
          },
          "design": { "template": "single", "gap": 8 },
          "categories": [
            { "id": 1, "name": { "ar": "المنصة", "en": "Main" }, "color": "#F5C542" },
            { "id": 2, "name": { "ar": "العائلات", "en": "Family" }, "color": "#38bdf8" }
          ],
          "blocks": [
            { "stand": "n", "tier": 1, "label": "101", "category": 1, "rows": [17, 17, 17] },
            { "stand": "n", "tier": 1, "label": "102", "category": 2, "away": true, "rows": [17, 17, 17] }
          ]
        }
        """);

    /// <summary>Four straight stands with round corners and a second tier above the straight ones: 24 blocks.</summary>
    public static JsonObject Rectangle()
    {
        const double Radius = 14;
        var draft = Single();
        draft["shape"] = Parse("""
            {
              "kind": "stands", "seatWidth": 0.5, "aisle": 1.2,
              "tiers": [
                { "id": 1, "rows": 4, "innerOffset": 0, "baseY": 1, "rowDepth": 0.8, "rowRise": 0.4 },
                { "id": 2, "rows": 3, "innerOffset": 4, "baseY": 5, "rowDepth": 0.8, "rowRise": 0.5 }
              ],
              "stands": [
                { "id": "e", "edge": { "type": "line", "x": 60.5, "z": 0, "nx": 1, "nz": 0, "length": 56 }, "blocks": [2, 2] },
                { "id": "se", "edge": { "type": "arc", "cx": 46.5, "cz": 28, "a": 14, "b": 14, "span": [0, 1.570796] }, "blocks": [1, 0] },
                { "id": "s", "edge": { "type": "line", "x": 0, "z": 42, "nx": 0, "nz": 1, "length": 93 }, "blocks": [3, 3] },
                { "id": "sw", "edge": { "type": "arc", "cx": -46.5, "cz": 28, "a": 14, "b": 14, "span": [1.570796, 3.141593] }, "blocks": [1, 0] },
                { "id": "w", "edge": { "type": "line", "x": -60.5, "z": 0, "nx": -1, "nz": 0, "length": 56 }, "blocks": [2, 2] },
                { "id": "nw", "edge": { "type": "arc", "cx": -46.5, "cz": -28, "a": 14, "b": 14, "span": [3.141593, 4.712389] }, "blocks": [1, 0] },
                { "id": "n", "edge": { "type": "line", "x": 0, "z": -42, "nx": 0, "nz": -1, "length": 93 }, "blocks": [3, 3] },
                { "id": "ne", "edge": { "type": "arc", "cx": 46.5, "cz": -28, "a": 14, "b": 14, "span": [4.712389, 6.283185] }, "blocks": [1, 0] }
              ]
            }
            """);
        var blocks = new JsonArray();
        foreach (var (tier, rows, offset) in new[] { (1, 4, 0d), (2, 3, 4d) })
        {
            var number = 0;
            foreach (var stand in draft["shape"]!["stands"]!.AsArray())
            {
                var count = stand!["blocks"]![tier - 1]!.GetValue<int>();
                for (var n = 0; n < count; n++)
                {
                    blocks.Add(new JsonObject
                    {
                        ["stand"] = stand["id"]!.GetValue<string>(),
                        ["tier"] = tier,
                        ["label"] = $"{(tier * 100) + ++number}",
                        ["category"] = tier,
                        ["rows"] = new JsonArray([.. Enumerable.Range(0, rows).Select(row => (JsonNode)Seats(stand["edge"]!, count, offset + ((row + 0.5) * 0.8)))]),
                    });
                }
            }
        }

        draft["blocks"] = blocks;
        return draft;

        static int Seats(JsonNode edge, int blocks, double offset)
        {
            var length = edge["length"]?.GetValue<double>() ?? Math.PI / 2 * (Radius + offset);
            return (int)Math.Floor(((length / blocks) - 1.2) / 0.5);
        }
    }

    /// <summary>The body of <c>POST /stadiums</c>.</summary>
    public static JsonObject New(JsonObject draft, string name = "Coral Park")
    {
        var request = draft.DeepClone().AsObject();
        request["requestId"] = Harness.TestClient.NewRequestId();
        request["name"] = new JsonObject { ["ar"] = "ساحة المرجان", ["en"] = name };
        request["city"] = new JsonObject { ["ar"] = "الإسكندرية", ["en"] = "Alexandria" };
        return request;
    }

    /// <summary>The body of <c>PUT /stadiums/{id}/layout</c>.</summary>
    public static JsonObject Change(JsonObject draft, int version)
    {
        var request = draft.DeepClone().AsObject();
        request["version"] = version;
        return request;
    }

    /// <summary>Replaces the value at a path like <c>shape.tiers[0].rows</c>, or removes it when there is no new one.</summary>
    public static JsonObject With(this JsonObject draft, string path, string? json)
    {
        var steps = Steps().Matches(path).Select(step => step.Value).ToList();
        JsonNode node = draft;
        foreach (var step in steps.SkipLast(1))
        {
            node = int.TryParse(step, out var at) ? node[at]! : node[step]!;
        }

        if (int.TryParse(steps[^1], out var index))
        {
            var list = node.AsArray();
            if (json is null)
            {
                list.RemoveAt(index);
            }
            else if (index == list.Count)
            {
                list.Add(JsonNode.Parse(json));
            }
            else
            {
                list[index] = JsonNode.Parse(json);
            }
        }
        else if (json is null)
        {
            node.AsObject().Remove(steps[^1]);
        }
        else
        {
            node[steps[^1]] = JsonNode.Parse(json);
        }

        return draft;
    }

    private static JsonObject Parse([System.Diagnostics.CodeAnalysis.StringSyntax(System.Diagnostics.CodeAnalysis.StringSyntaxAttribute.Json)] string json) =>
        JsonNode.Parse(json)!.AsObject();

    [GeneratedRegex(@"[^.\[\]]+")]
    private static partial Regex Steps();
}
