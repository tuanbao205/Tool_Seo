import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/lib/query/query-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hupuna SEO", template: "%s · Hupuna SEO" },
  description:
    "SEO intelligence, content operations và governed AI trong một workflow.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <a className="skipLink" href="#main-content">
          Bỏ qua điều hướng
        </a>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
