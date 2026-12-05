import type { Metadata } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { SmoothScrollProvider } from "@/design-system/motion/SmoothScrollProvider";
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

const THEME_INIT_SCRIPT = `(function(){try{var r=document.documentElement;var raw=localStorage.getItem('ulvenik.appearance.v1');var p=raw?JSON.parse(raw):{};var t=p.theme||'dark';var resolved=t==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;r.classList.remove('theme-dark','theme-light');r.classList.add(resolved==='light'?'theme-light':'theme-dark');r.dataset.theme=resolved;r.dataset.reduceMotion=String(Boolean(p.reduceMotion));var sizes={small:'14px',standard:'16px',large:'18px',extraLarge:'20px'};if(p.textSize&&sizes[p.textSize])r.style.fontSize=sizes[p.textSize];var dir=localStorage.getItem('ulvenik.dir.v1');if(dir==='rtl')r.dir='rtl';}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      data-scroll-behavior="smooth"
      className={`theme-dark ${barlowCondensed.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <ThemeProvider>
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
