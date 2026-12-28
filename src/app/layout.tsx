import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "금 & 석유 시세 대시보드 | Physics Dashboard",
  description: "Matter.js 물리 엔진을 활용한 인터랙티브 금 및 석유 시세 조회 대시보드",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        {children}
        <footer className="relative z-10 py-4 text-center text-xs text-slate-500">
          <a href="/privacy.html" className="underline">개인정보 처리방침</a>
        </footer>
      </body>
    </html>
  );
}
