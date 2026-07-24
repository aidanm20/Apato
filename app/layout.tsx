import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import AuthWidget from "@/components/AuthWidget";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Reimagine Renting",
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-gray-100">
          <div className="flex items-center justify-between px-6 py-3.5 max-w-6xl mx-auto">
            <Link href="/" className="flex items-center gap-2 font-bold text-gray-900 tracking-tight">
              <span className="w-2 h-2 rounded-full bg-green-700" aria-hidden="true" />
              Reimagine Renting
            </Link>
            <div className="flex items-center gap-3">
              <Link
                href="/account"
                className="border border-gray-300 text-gray-900 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors"
              >
                My Comparisons
              </Link>
              <AuthWidget />
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
