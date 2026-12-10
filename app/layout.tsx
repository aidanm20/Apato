import type { Metadata } from "next";
import { Baloo_2, Inter } from "next/font/google";
import Link from "next/link";
import AuthWidget from "@/components/AuthWidget";
import MobileNav from "@/components/MobileNav";
import "./globals.css";

const baloo = Baloo_2({
  variable: "--font-baloo",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Apato",
  description: "Compare the properties you've already found — costs, commute, and fit for your real life.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${baloo.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col text-ink">
        <header className="sticky top-0 z-40 bg-cream/95 backdrop-blur border-b-2 border-ink">
          <div className="flex items-center justify-between px-6 py-3.5 max-w-6xl mx-auto">
            <Link href="/" className="font-display font-extrabold text-lg tracking-tight text-ink">
              Apato
            </Link>
            <div className="flex items-center gap-3">
              <Link
                href="/about"
                className="hidden sm:inline-block text-center border-2 border-ink text-ink text-sm font-bold px-4 py-2 rounded-full hover:bg-cream-raised transition-colors"
              >
                About Us
              </Link>
              <Link
                href="/account"
                className="hidden sm:inline-block text-center border-2 border-ink text-ink text-sm font-bold px-4 py-2 rounded-full hover:bg-cream-raised transition-colors"
              >
                My Comparisons
              </Link>
              <AuthWidget />
              <MobileNav />
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
