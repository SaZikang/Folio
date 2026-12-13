"use client";

import { useState, type ReactNode } from "react";
import { Gem, Layers } from "lucide-react";
import type { Holding } from "@/lib/finance";

const localLogos = new Set([
  "APLD",
  "IREN",
  "MU",
  "NOW",
  "NVDA",
  "ORCL",
  "SOFI",
]);

export function stockLogoSource(symbol: string) {
  const ticker = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.\-^]{0,19}$/.test(ticker)) return null;
  return localLogos.has(ticker)
    ? `/stock-logos/${ticker}.png`
    : `https://images.financialmodelingprep.com/symbol/${encodeURIComponent(ticker)}.png`;
}

function IdentityImage({
  src,
  label,
  fallback,
  stock = false,
}: {
  src: string | null;
  label: string;
  fallback: ReactNode;
  stock?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return (
    <span
      className={`holding-identity-icon ${stock ? "stock-company-logo" : ""}`}
      data-logo-tone={src === "/stock-logos/IREN.png" ? "dark" : undefined}
    >
      {src && failedSource !== src ? (
        <img
          src={src}
          alt={label}
          width={40}
          height={40}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(src)}
        />
      ) : (
        <span aria-label={label}>{fallback}</span>
      )}
    </span>
  );
}

export function HoldingIcon({
  holding,
}: {
  holding: Pick<Holding, "asset" | "symbol" | "name" | "image">;
}) {
  if (holding.asset === "stocks") {
    return (
      <IdentityImage
        src={stockLogoSource(holding.symbol)}
        label={`${holding.name || holding.symbol} logo`}
        fallback={holding.symbol.trim().slice(0, 4).toUpperCase() || "—"}
        stock
      />
    );
  }
  return (
    <IdentityImage
      src={holding.asset === "pokemon" ? holding.image || null : null}
      label={holding.name || (holding.asset === "gold" ? "Gold" : "Pokémon")}
      fallback={
        holding.asset === "gold" ? <Gem size={21} /> : <Layers size={21} />
      }
    />
  );
}
