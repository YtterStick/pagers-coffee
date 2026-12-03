"use client";

import React from "react";

interface PagersLogoProps {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  subtitle?: string;
  invert?: boolean;
}

export function PagersLogo({
  size = "md",
  showSubtitle = false,
  subtitle = "2F GV SQUARE · LAGRO QC",
  invert = false,
}: PagersLogoProps) {
  const imgSize =
    size === "lg" ? "w-11 h-11" : size === "sm" ? "w-8 h-8" : "w-9 h-9";

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`relative ${imgSize} rounded-xl overflow-hidden border border-blue-400/25 bg-[#131B2E] shadow-sm shrink-0 flex items-center justify-center`}
      >
        <img
          src="/images/pagers-logo.jpg"
          alt="Pager's Coffee House"
          className="w-full h-full object-cover"
        />
        <span
          className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full bg-[#10B981] ring-2 ring-[#0B1020]"
          aria-hidden="true"
        />
      </div>
      <div className="leading-none">
        <div
          className={`flex items-baseline gap-1.5 font-display tracking-wide uppercase ${
            size === "lg"
              ? "text-lg"
              : size === "sm"
              ? "text-sm"
              : "text-base"
          }`}
        >
          <span
            className={
              invert
                ? "text-white"
                : "text-[#2563EB] dark:text-[#F4F6FA]"
            }
          >
            PAGER&apos;S
          </span>
          <span className="text-[#F5B800]">COFFEE</span>
        </div>
        {showSubtitle && (
          <div
            className={`text-[10px] font-mono uppercase tracking-wider mt-1 ${
              invert
                ? "text-slate-300"
                : "text-[#64748B] dark:text-[#94A3B8]"
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
