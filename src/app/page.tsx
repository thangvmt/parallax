import { Suspense } from "react";
import { ParallaxApp } from "@/components/ParallaxApp";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F4F5F9] text-sm font-semibold text-slate-500">
          Loading Parallax...
        </div>
      }
    >
      <ParallaxApp />
    </Suspense>
  );
}
