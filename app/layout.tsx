import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agadia Hub Services — Prior Auth Prototype",
  description: "SMART on FHIR + Da Vinci PAS prior authorization prototype",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
