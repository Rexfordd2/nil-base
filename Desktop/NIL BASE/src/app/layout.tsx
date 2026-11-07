import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isDemoModeEnabled } from "@/lib/demo-mode";
import "./globals.css";

export const metadata: Metadata = {
  title: "NIL Base",
  description:
    "Independent deal ops and clearance intelligence for advisor-side NIL workflow.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const content = (
    <html lang="en">
      <body>{children}</body>
    </html>
  );

  if (isDemoModeEnabled()) {
    return content;
  }

  const { ClerkProvider } = await import("@clerk/nextjs");
  return <ClerkProvider>{content}</ClerkProvider>;
}
