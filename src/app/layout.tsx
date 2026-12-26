import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SITE } from "@/lib/seo";
import "./globals.css";

// Fonts are vendored in src/fonts (variable, latin subset): nothing loads
// from Google or any third party, in the browser or at build time.
const archivo = localFont({
  src: "../fonts/archivo-variable-latin.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-archivo",
  display: "swap",
});

const hanken = localFont({
  src: "../fonts/hanken-grotesk-variable-latin.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-hanken",
  display: "swap",
});

const space = localFont({
  src: "../fonts/space-grotesk-variable-latin.woff2",
  weight: "300 700",
  style: "normal",
  variable: "--font-space",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  verification: {
    google: "5PsjQYlCMILsjXZ3uw9Q3k9WQ1E8tKNRUGrJk7n5aow",
  },
  title: {
    default: "AceVolumes | Digital Systems That Make Results Easier",
    template: "%s | AceVolumes",
  },
  description:
    "AceVolumes builds digital systems that make results easier: websites, e-commerce stores, branding, marketing, AI content and custom software. Lagos studio, clients worldwide since 2016.",
  openGraph: {
    title: "AceVolumes",
    description:
      "Digital systems that make results easier: websites, e-commerce stores, branding, marketing, AI content and custom software. Lagos studio, clients in the US and worldwide since 2016.",
    type: "website",
    locale: "en_NG",
    siteName: "AceVolumes",
  },
  twitter: {
    card: "summary_large_image",
    title: "AceVolumes: Digital Systems That Make Results Easier",
    description:
      "Websites, e-commerce stores, branding, marketing, AI content and custom software. Lagos studio, clients in the US and worldwide since 2016.",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf9f5",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
      </head>
      <body
        className={`${archivo.variable} ${hanken.variable} ${space.variable} grain antialiased`}
      >
          {children}
      </body>
    </html>
  );
}
