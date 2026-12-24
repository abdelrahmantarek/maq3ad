import type ar from "../ar/media";

/** The image viewer's own words. They are fetched with it, at the first press on a picture. */
const media: typeof ar = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  reset: "Show the whole picture",
  zoom: "Zoom {percent}%",
  tools: "Picture size",
  loading: "Loading the picture",
  failed: "The picture could not be loaded",
  failedText: "Check your connection, then try again.",
  next: "Next picture",
  previous: "Previous picture",
  count: "{n} of {total}",
};

export default media;
