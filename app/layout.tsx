import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/figtree";
import "@fontsource-variable/source-serif-4";
import { AltClicks, ProblemReporter } from "@/components/live";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Student Classroom", template: "%s | Student Classroom" },
  description: "Your classes, groups and messages in one place.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<ProblemReporter /><AltClicks /></body>
    </html>
  );
}
