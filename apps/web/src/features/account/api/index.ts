import { httpAccount } from "./http";
import { mockAccount } from "./mock";
import type { AccountApi } from "./types";

// Compared in place so that the bundler drops the mock from a live build.
export const accountApi: AccountApi = process.env.NEXT_PUBLIC_API_MODE === "mock" ? mockAccount : httpAccount;
export type * from "./types";
