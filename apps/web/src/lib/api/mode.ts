/** "mock" serves each feature's mock.ts instead of calling the API. */
export const apiMode: "live" | "mock" =
  process.env.NEXT_PUBLIC_API_MODE === "mock" ? "mock" : "live";

export const isMock = apiMode === "mock";
