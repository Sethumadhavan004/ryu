import type { Metadata } from "next";
import { Geist, Geist_Mono, Zen_Antique } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display face for the wordmark, states, and eyebrows only — Zen Antique's
// rougher, ink-brushed antique-type character; body stays Geist. The face
// ships in a single weight, so bold styles render at 400.
const zenAntique = Zen_Antique({
  variable: "--font-shippori",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "RYU",
  description: "A truly voice-based assistant",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${zenAntique.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
