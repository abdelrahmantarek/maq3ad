import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isMock } from "@/lib/api/mode";

export const metadata: Metadata = { title: "UI kit: crash", robots: { index: false, follow: false } };

/** A page that fails on the server, to look at and test the error page. Mock mode only. */
export default function CrashPage() {
  if (!isMock) notFound();
  return (
    <Suspense>
      <Crash />
    </Suspense>
  );
}

async function Crash(): Promise<null> {
  await connection();
  throw new Error("The crash page crashed, as it should");
}
