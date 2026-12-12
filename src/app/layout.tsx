import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000"),
  ),
  title: { default: "Fourth", template: "%s · Fourth" },
  description: "Your padel group's concierge. Fill the game, not the group chat.",
  appleWebApp: { capable: true, title: "Fourth", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1113" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <header className="mx-auto w-full max-w-xl px-6 pt-6 pb-2 flex items-center justify-between">
          <Link href="/" className="font-display text-2xl tracking-tight">
            Fourth
          </Link>
        </header>
        <main className="mx-auto w-full max-w-xl flex-1 px-6 pb-16">{children}</main>
      </body>
    </html>
  );
}
