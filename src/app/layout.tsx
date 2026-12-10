import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { siteConfig } from "@/config/site";
import { ConsoleCleaner } from "@/components/ui/console-cleaner";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-config";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import { LOCALE_INIT_SCRIPT } from "@/lib/i18n";
import { AppImageKitProvider } from "@/components/media/imagekit-provider";
import "./globals.css";

const montserrat = localFont({
  src: [
    {
      path: "./fonts/Montserrat-Regular.ttf",
      weight: "100 500",
      style: "normal",
    },
    {
      path: "./fonts/Montserrat-Bold.ttf",
      weight: "600 900",
      style: "normal",
    },
  ],
  variable: "--font-montserrat",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="en"
      className={`${montserrat.variable} light`}
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LOCALE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased bg-[var(--bg-main)] text-[var(--text-body)] transition-colors duration-200">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){if(typeof window!=='undefined'){window.console.log=function(){};window.console.info=function(){};window.console.debug=function(){};var w=window.console.warn;window.console.warn=function(){var m=arguments[0];if(typeof m==='string'&&(m.indexOf('Fast Refresh')!==-1||m.indexOf('React DevTools')!==-1||m.indexOf('Image with src')!==-1)){return;}w.apply(window.console,arguments);};}})();`,
          }}
        />
        <ConsoleCleaner />
        <ThemeProvider>
          <LocaleProvider>
            <AppImageKitProvider>{children}</AppImageKitProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
