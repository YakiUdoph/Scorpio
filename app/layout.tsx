import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Scorpio: do these subtitles match your video?",
  description: "Check that a subtitle file belongs to this cut before you publish, and hear the first place it doesn’t.",
};
export const viewport: Viewport = { themeColor: "#f6f2ea" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
