import type { Metadata } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { ThemeProvider } from "@/design-system/providers/ThemeProvider";
import "./globals.css";

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ULVENIK — Dog Training, Conditioning, Health & Progress",
  description:
    "Record everything. Organise everything. Never lose your dog's journey.",
  icons: {
    icon: [
      { url: "/brand/white_mountain_only.svg", type: "image/svg+xml" },
      { url: "/brand/app_icon_solid.png", type: "image/png" },
    ],
    shortcut: "/brand/white_mountain_only.svg",
    apple: "/brand/app_icon_solid.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`theme-dark ${barlowCondensed.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
