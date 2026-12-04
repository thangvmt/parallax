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
  title: "Parallax · Solana Copy-Trade Forensics",
  description:
    "Test if a Solana wallet's PnL survives your copy delay. Model +10s to +3m fill drag on CoinGecko 1m candles, compare 2-3 wallets head-to-head, and unmask shared app relayers.",
  openGraph: {
    title: "Parallax · Solana Copy-Trade Forensics",
    description:
      "Test if a Solana wallet's PnL survives your copy delay. Model +10s to +3m fill drag on CoinGecko 1m candles & filter shared app relayers.",
    url: "https://parallax.tatthang.io",
    siteName: "Parallax",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Parallax · Solana Copy-Trade Forensics",
    description:
      "Test if a Solana wallet's PnL survives your copy delay. Model +10s to +3m fill drag on CoinGecko 1m candles & filter shared app relayers.",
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
