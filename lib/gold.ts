import Decimal from "decimal.js";

export const GRAMS_PER_TROY_OUNCE = 31.1034768;
export const goldGrams = (ounces: number) =>
  new Decimal(ounces).mul(GRAMS_PER_TROY_OUNCE).toNumber();
export const goldPricePerGram = (ouncePrice: number) =>
  new Decimal(ouncePrice).div(GRAMS_PER_TROY_OUNCE).toNumber();

/** Quotes and existing ledger records use troy ounces; input uses grams. */
export function goldTradeFromGrams(grams: number, pricePerGram: number) {
  if (
    !Number.isFinite(grams) ||
    grams <= 0 ||
    !Number.isFinite(pricePerGram) ||
    pricePerGram <= 0
  )
    throw new Error(
      "Enter positive grams and a purchase or sale price per gram.",
    );
  return {
    quantity: new Decimal(grams).div(GRAMS_PER_TROY_OUNCE).toNumber(),
    price: new Decimal(pricePerGram).mul(GRAMS_PER_TROY_OUNCE).toNumber(),
  };
}
