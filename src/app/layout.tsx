import type { Metadata } from "next";
import { Caveat, Fraunces, IBM_Plex_Mono, Public_Sans } from "next/font/google";
import "./globals.css";

const serif = Fraunces({ variable: "--font-serif", subsets: ["latin"], axes: ["SOFT", "opsz"] });
const body = Public_Sans({ variable: "--font-body", subsets: ["latin"] });
const script = Caveat({ variable: "--font-script", subsets: ["latin"], weight: ["500", "700"] });
const code = IBM_Plex_Mono({ variable: "--font-code", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://pageforge-atx.pages.dev"),
  title: { default: "PageForge: hundreds of SEO pages from one template", template: "%s · PageForge" },
  description: "PageForge turns a template and a data table into SEO pages: alternatives, city pages, comparisons and blog posts, published to WordPress. By Talha Labs.",
  openGraph: { images: ["/og.png"] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${body.variable} ${script.variable} ${code.variable} antialiased`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
