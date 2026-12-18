import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { themeScript } from "@/components/app/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Get Interview Ready — DSA, LLD, HLD & System Design", template: "%s · Get Interview Ready" },
  description: "Personal 90-day preparation platform for Google SDE2: DSA, LLD, HLD and system design.",
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#141418" }, { color: "#fafafa" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} dark`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        {children}
        <Toaster position="bottom-right" theme="system" toastOptions={{ className: "!bg-surface !text-foreground !border-border" }} />
      </body>
    </html>
  );
}
