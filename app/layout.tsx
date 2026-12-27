import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL("https://scorpio-subtitles.vercel.app"),
  title: "Scorpio: do these subtitles match your video?",
  description: "Check that a subtitle file belongs to this cut before you publish, and hear the first place it doesn’t.",
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#a67cf8" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
