import { httpSchedule } from "./http";
import { mockSchedule } from "./mock";
import type { ScheduleApi } from "./types";

// Compared in place so that the bundler drops the mock from a live build.
export const scheduleApi: ScheduleApi = process.env.NEXT_PUBLIC_API_MODE === "mock" ? mockSchedule : httpSchedule;
export type * from "./types";
