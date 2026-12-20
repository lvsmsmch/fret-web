import "@fontsource-variable/figtree";
import "./globals.css";
export const metadata = {
  title: "Fret • Guitar songbook",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
