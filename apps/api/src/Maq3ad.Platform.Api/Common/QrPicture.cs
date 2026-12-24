using QRCoder;

namespace Maq3ad.Platform.Api.Common;

/// <summary>The QR codes customers show: at a gate, or at a pitch.</summary>
public static class QrPicture
{
    public const string ContentType = "image/svg+xml; charset=utf-8";

    /// <summary>
    /// A dark-on-white code with its quiet zone, scalable to any size. Medium error correction reads
    /// through a scratched or dimmed screen.
    /// </summary>
    public static string Svg(string content)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(content, QRCodeGenerator.ECCLevel.M);
        using var code = new SvgQRCode(data);
        return code.GetGraphic(8, "#000000", "#ffffff", drawQuietZones: true, SvgQRCode.SizingMode.ViewBoxAttribute);
    }
}
