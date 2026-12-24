import type { Metadata } from "next";
// Fonts ship with the app: the hospital network has no route to Google Fonts.
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/500.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "@fontsource/ibm-plex-sans-thai/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "BPK ER Morning Command Center",
  description: "ER waiting-time command center dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[var(--color-bg-base)] text-[var(--color-text-primary)] font-sans">
        {children}
      </body>
    </html>
  );
}
