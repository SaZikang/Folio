import {
  Banknote,
  BriefcaseBusiness,
  BusFront,
  ChartNoAxesCombined,
  Clapperboard,
  Dice5,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Layers,
  Plane,
  ReceiptText,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

const categoryIcons: Record<string, LucideIcon> = {
  food: Utensils,
  dining: Utensils,
  restaurant: Utensils,
  cafe: Utensils,
  "food & drinks": Utensils,
  "food and drinks": Utensils,
  gamble: Dice5,
  gambling: Dice5,
  betting: Dice5,
  entertainment: Clapperboard,
  transport: BusFront,
  transportation: BusFront,
  petrol: BusFront,
  fuel: BusFront,
  shopping: ShoppingBag,
  groceries: ShoppingBasket,
  grocery: ShoppingBasket,
  bills: ReceiptText,
  bill: ReceiptText,
  utilities: Zap,
  income: Banknote,
  salary: BriefcaseBusiness,
  education: GraduationCap,
  health: HeartPulse,
  healthcare: HeartPulse,
  medical: HeartPulse,
  rent: House,
  housing: House,
  travel: Plane,
  gifts: Gift,
  gift: Gift,
};

const assetIcons: Record<string, LucideIcon> = {
  stocks: ChartNoAxesCombined,
  gold: Gem,
  pokemon: Layers,
};

/** A shared visual for activity, current-month transactions and month archives. */
export function TransactionIcon({
  category,
  asset = "cash",
  className = "",
}: {
  category?: string | null;
  asset?: string;
  className?: string;
}) {
  const key = (category || "").trim().replace(/\s+/g, " ").toLowerCase();
  const Icon =
    asset === "cash"
      ? categoryIcons[key] || Wallet
      : assetIcons[asset] || Wallet;
  return (
    <span
      className={`transaction-category-icon ${className}`}
      aria-hidden="true"
    >
      <Icon size={18} strokeWidth={1.8} />
    </span>
  );
}
