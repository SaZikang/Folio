import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "./globals.css";
import "./motion.css";
import "./overview.css";
import "./system.css";
import "./home.css";
import "./refinement.css";
export const metadata = {
  title: "Folio — Your finances, together",
  description: "Your cash, investments and collections in one clear view.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
