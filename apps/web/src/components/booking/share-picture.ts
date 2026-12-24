import type { Locale } from "@/i18n/config";
import type { ShareContent } from "./share-content";

const width = 1080;
const edge = 56;
const inner = 72;
const start = edge + inner;
const end = width - start;
const centre = width / 2;

const ink = "#152420";
const muted = "#626e6a";
const teal = "#0b5c57";
const paper = "#faf5ec";
const line = "#d9ccb4";

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`No picture at ${src}`));
    image.src = src;
  });
}

/** An SVG that says its size: without one, not every browser can draw it on a canvas. */
async function vector(src: string, size: number): Promise<HTMLImageElement> {
  const text = src.startsWith("data:")
    ? decodeURIComponent(src.slice(src.indexOf(",") + 1))
    : await fetch(src).then((answer) => {
        if (!answer.ok) throw new Error(`No picture at ${src}`);
        return answer.text();
      });
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  root.setAttribute("width", String(size));
  root.setAttribute("height", String(size));
  return picture(`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`);
}

/**
 * The booking on one tall picture, in the site's colours and letters: a check, what was booked, its
 * facts and, where there is one, the code for the door.
 */
export async function drawPicture(
  content: ShareContent,
  words: { locale: Locale; site: string; heading: string },
): Promise<File> {
  const rtl = words.locale === "ar";
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, bold = true) => `${bold ? 700 : 400} ${size}px ${family}`;
  const [badges, code] = await Promise.all([
    content.badges ? Promise.all(content.badges.map((src) => vector(src, 168))) : null,
    content.entry ? content.entry.src().then((src) => vector(src, 440)) : null,
    // The faces that stand in for a missing one are looked for on the device, and refuse when it has none.
    document.fonts.load(font(40), content.title).catch(() => null),
    document.fonts.load(font(40, false), content.title).catch(() => null),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  const pen = canvas.getContext("2d")!;

  const wrap = (text: string, most: number): string[] =>
    text.split("\n").flatMap((whole) => {
      const lines: string[] = [];
      let current = "";
      for (const word of whole.split(" ")) {
        const longer = current ? `${current} ${word}` : word;
        if (current && pen.measureText(longer).width > most) {
          lines.push(current);
          current = word;
        } else {
          current = longer;
        }
      }
      return [...lines, current];
    });

  /** Goes down the picture once to measure it and once to draw it, so that the two cannot differ. */
  const compose = (draw: boolean): number => {
    pen.direction = rtl ? "rtl" : "ltr";
    pen.textBaseline = "alphabetic";
    const write = (text: string, x: number, y: number) => {
      if (draw) pen.fillText(text, x, y);
    };
    const rule = (y: number) => {
      if (!draw) return;
      pen.strokeStyle = line;
      pen.lineWidth = 3;
      pen.setLineDash([12, 12]);
      pen.beginPath();
      pen.moveTo(start, y);
      pen.lineTo(end, y);
      pen.stroke();
      pen.setLineDash([]);
    };

    let y = edge + 64;
    if (draw) {
      const green = pen.createLinearGradient(centre - 70, y, centre + 70, y + 140);
      green.addColorStop(0, "#2dbd7e");
      green.addColorStop(1, "#0f8f5f");
      pen.fillStyle = green;
      pen.beginPath();
      pen.arc(centre, y + 70, 70, 0, Math.PI * 2);
      pen.fill();
      pen.strokeStyle = "#ffffff";
      pen.lineWidth = 13;
      pen.lineCap = "round";
      pen.lineJoin = "round";
      pen.beginPath();
      pen.moveTo(centre - 33, y + 72);
      pen.lineTo(centre - 9, y + 95);
      pen.lineTo(centre + 36, y + 48);
      pen.stroke();
      pen.lineCap = "butt";
    }
    y += 140 + 62;
    pen.textAlign = "center";
    pen.fillStyle = teal;
    pen.font = font(40);
    write(words.heading, centre, y);
    y += 44;

    if (badges) {
      if (draw) {
        // The first of the two stands where reading starts.
        const [first, second] = rtl ? [badges[1]!, badges[0]!] : [badges[0]!, badges[1]!];
        pen.drawImage(first, centre - 40 - 168, y, 168, 168);
        pen.drawImage(second, centre + 40, y, 168, 168);
      }
      y += 168 + 12;
    }
    pen.fillStyle = ink;
    pen.font = font(56);
    for (const text of wrap(content.title, end - start)) {
      y += 70;
      write(text, centre, y);
    }
    y += 52;
    rule(y);

    y += 12;
    for (const { label, value, code: letters } of content.rows) {
      pen.font = font(34, false);
      const room = end - start - pen.measureText(label).width - 40;
      pen.fillStyle = muted;
      pen.textAlign = "start";
      write(label, rtl ? end : start, y + 54);
      pen.fillStyle = letters ? teal : ink;
      pen.font = font(36);
      pen.textAlign = rtl ? "left" : "right";
      // A code is read from left to right in every language.
      if (letters) pen.direction = "ltr";
      for (const text of wrap(value, room)) {
        y += 54;
        write(text, rtl ? start : end, y);
      }
      pen.direction = rtl ? "rtl" : "ltr";
      y += 14;
    }

    if (code && content.entry) {
      y += 26;
      rule(y);
      y += 34;
      if (draw) pen.drawImage(code, centre - 220, y, 440, 440);
      y += 440 + 50;
      pen.textAlign = "center";
      pen.fillStyle = teal;
      pen.font = font(52);
      pen.direction = "ltr";
      write(content.entry.code, centre, y);
      pen.direction = rtl ? "rtl" : "ltr";
      pen.fillStyle = muted;
      pen.font = font(30, false);
      for (const text of wrap(content.entry.hint, end - start)) {
        y += 46;
        write(text, centre, y);
      }
    }
    y += 56;
    const card = y;
    pen.textAlign = "center";
    pen.fillStyle = teal;
    pen.font = font(34);
    write(words.site, centre, card + 62);
    pen.fillStyle = muted;
    pen.font = font(28, false);
    pen.direction = "ltr";
    write(window.location.host, centre, card + 104);
    return card;
  };

  const card = compose(false);
  canvas.height = card + 148;
  pen.fillStyle = paper;
  pen.fillRect(0, 0, width, canvas.height);
  pen.fillStyle = "#ffffff";
  pen.strokeStyle = "#eae0ce";
  pen.lineWidth = 3;
  pen.beginPath();
  pen.roundRect(edge, edge, width - 2 * edge, card - edge, 44);
  pen.fill();
  pen.stroke();
  compose(true);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture could not be made");
  return new File([blob], `${content.file}.png`, { type: "image/png" });
}
