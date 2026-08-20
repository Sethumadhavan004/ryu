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
      <body className="min-h-full flex flex-col">
        {/* The cave wall: Hokusai's Great Wave (public domain), sunk into
            night. Layers: the print, a color-blend that re-inks it into the
            dragon blues, then vignette + ember. Fixed behind all pages. */}
        <div aria-hidden className="fixed inset-0 -z-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/kanagawa.jpg"
            alt=""
            className="h-full w-full object-cover"
            style={{ objectPosition: "35% 40%", filter: "brightness(.4) contrast(1.14) saturate(.8)" }}
          />
          <div className="absolute inset-0" style={{ background: "#1d3f72", mixBlendMode: "color" }} />
          <div
            className="absolute inset-0"
            style={{
              background: `
                radial-gradient(ellipse 70% 45% at 50% 108%, rgba(255,180,92,.14), transparent),
                radial-gradient(140% 110% at 50% 38%, transparent 45%, rgba(2,4,9,.85) 100%),
                linear-gradient(rgba(5,7,13,.42), rgba(5,7,13,.42))`,
            }}
          />
        </div>
        {children}
      </body>
    </html>
  );
}
