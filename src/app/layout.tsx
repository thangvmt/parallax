import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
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
  title: "Parallax · Solana Pre-Copy Filter & Token Risk Desk",
  description:
    "Compare 2-3 copy-trade wallets head-to-head, verify +2s/+5s/+10s tick tape & +10s/+3m 1m OHLCV drag, inspect Jupiter v1 executable size quotes, verify Solana RPC fills, and audit 14 tokenized US xStocks.",
  openGraph: {
    title: "Parallax · Solana Pre-Copy Filter & Token Risk Desk",
    description:
      "Compare copy-trade wallets, check Jupiter v1 executable size quotes, verify +2s/+5s/+10s tick fills, unmask relayers & audit 14 tokenized xStocks.",
    url: "https://parallax.tatthang.io",
    siteName: "Parallax",
    type: "website",
    images: [
      {
        url: "/og-card.png?v=4",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Parallax · Solana Pre-Copy Filter & Token Risk Desk",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Parallax · Solana Pre-Copy Filter & Token Risk Desk",
    description:
      "Compare copy-trade wallets, check Jupiter v1 executable size quotes, verify +2s/+5s/+10s tick fills & audit 14 tokenized xStocks.",
    images: [
      {
        url: "/og-card.png?v=4",
        alt: "Parallax · Solana Pre-Copy Filter & Token Risk Desk",
      },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F8F9FB] text-[#111526]">
        {children}
        {process.env.VERCEL === "1" ? <Analytics /> : null}
      </body>
    </html>
  );
}
