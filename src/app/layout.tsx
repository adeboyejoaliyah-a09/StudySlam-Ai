import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Variance Read",
  description: "AI-powered academic examination simulator",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en"><body>{children}</body></html>;
}
