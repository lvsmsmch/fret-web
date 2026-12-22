import "@fontsource-variable/figtree";
import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Fret",
  description:
    "Guitar chords and lyrics. Change the key, check a fingering and let the page scroll while you play.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#0f1419",
};
// Applied before the first paint, so a light page never flashes dark.
const theme = `try{document.documentElement.dataset.theme=localStorage.getItem("fret.theme")||"dark"}catch{}`;
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
