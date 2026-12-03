import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://parallax.tatthang.io"),
  title: "Parallax · Solana Pre-Trade Reality Check",
  description:
    "Check any Solana coin before buying, or any wallet before copying. Catches micro-buy maker bots, ticker clones, non-DEX transfer dumpers, and shared app relayers. Data by CoinGecko API.",
  openGraph: {
    title: "Parallax · Solana Pre-Trade Reality Check",
    description:
      "Check any Solana coin before buying, or any wallet before copying. Catches micro-buy maker bots, ticker clones, non-DEX transfer dumpers, and shared app relayers. Data by CoinGecko API.",
    url: "https://parallax.tatthang.io",
    siteName: "Parallax",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Parallax · Solana Pre-Trade Reality Check",
    description:
      "Check any Solana coin before buying, or any wallet before copying. Catches micro-buy maker bots, ticker clones, non-DEX transfer dumpers, and shared app relayers. Data by CoinGecko API.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F4F5F9] text-[#181C2E]">
        {children}
      </body>
    </html>
  );
}
