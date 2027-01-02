import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { siteConfig } from "@/config/site";
import { ConsoleCleaner } from "@/components/ui/console-cleaner";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-config";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import { LOCALE_INIT_SCRIPT } from "@/lib/i18n";
import { AppImageKitProvider } from "@/components/media/imagekit-provider";
import { SiteMotionShell } from "@/components/motion/site-motion-shell";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import { DEFAULT_WEBSITE_CONFIG } from "@/config/website-themes";
import { platformPlansService } from "@/server/platform/platform-plans-service";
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
  preload: true,
  fallback: ["system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#07091a" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} | Connected School Management SaaS Platform`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  manifest: "/manifest.webmanifest",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: siteConfig.name,
    title: `${siteConfig.name} | Connected School Management SaaS Platform`,
    description: siteConfig.description,
    url: siteConfig.url,
    images: [
      {
        url: "/images/og/scholonix-home.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "ScholoNix — Connected School Management SaaS Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} | Connected School Management SaaS Platform`,
    description: siteConfig.description,
    images: [
      {
        url: "/images/og/scholonix-home.jpg",
        alt: "ScholoNix — Connected School Management SaaS Platform",
      },
    ],
  },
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

export default async function RootLayout({ children }: RootLayoutProps) {
  let websiteConfig = DEFAULT_WEBSITE_CONFIG;
  try {
    const { settings } = await platformPlansService.listPublicPlansAndSettings();
    if (settings.websiteConfig) {
      websiteConfig = settings.websiteConfig;
    }
  } catch {
    websiteConfig = DEFAULT_WEBSITE_CONFIG;
  }

  return (
    <html
      lang="en"
      className={`${montserrat.variable} light`}
      data-theme="light"
      data-site-theme={websiteConfig.websiteTheme}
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
            <WebsiteConfigProvider config={websiteConfig}>
              <AppImageKitProvider>
                <SiteMotionShell />
                {children}
              </AppImageKitProvider>
            </WebsiteConfigProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
