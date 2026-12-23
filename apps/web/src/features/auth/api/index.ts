import { httpAuth } from "./http";
import { mockAuth } from "./mock";
import type { AuthApi } from "./types";

// Compared in place so that the bundler drops the mock from a live build.
export const authApi: AuthApi = process.env.NEXT_PUBLIC_API_MODE === "mock" ? mockAuth : httpAuth;
export type * from "./types";
