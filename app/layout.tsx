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
        <header className="flex items-center justify-between px-6 py-3 border-b">
          <Link href="/" className="font-semibold">Reimagine Renting</Link>
          <div className="flex items-center gap-4">
            <Link href="/account" className="text-sm text-gray-500 hover:underline">My Comparisons</Link>
            <AuthWidget />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
