import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "@fontsource-variable/public-sans";
import { AltClicks, ProblemReporter } from "@/components/live";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Student Classroom", template: "%s | Student Classroom" },
  description: "Your classes, groups and messages in one place.",
};

export default async function Layout({ children }: { children: ReactNode }) {
  // Every page is made per visit, because its scripts carry that visit's own nonce (see proxy.ts).
  await connection();
  return (
    <html lang="en">
      <body>{children}<ProblemReporter /><AltClicks /></body>
    </html>
  );
}
