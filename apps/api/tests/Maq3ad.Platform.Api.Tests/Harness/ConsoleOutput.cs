using System.Text;

namespace Maq3ad.Platform.Api.Tests.Harness;

/// <summary>What one test's command prints, while other tests run at the same time.</summary>
internal static class ConsoleOutput
{
    private static readonly AsyncLocal<StringWriter?> Listening = new();

    static ConsoleOutput() => Console.SetOut(new Splitter(Console.Out));

    public static async Task<string> OfAsync(Func<Task> work)
    {
        var heard = new StringWriter();
        Listening.Value = heard;
        try
        {
            await work();
        }
        finally
        {
            Listening.Value = null;
        }

        return heard.ToString();
    }

    private sealed class Splitter(TextWriter everybodyElse) : TextWriter
    {
        public override Encoding Encoding => everybodyElse.Encoding;

        public override void Write(char value) => (Listening.Value ?? everybodyElse).Write(value);

        public override void Write(string? value) => (Listening.Value ?? everybodyElse).Write(value);

        public override void WriteLine(string? value) => (Listening.Value ?? everybodyElse).WriteLine(value);
    }
}
