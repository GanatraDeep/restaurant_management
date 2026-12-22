import {
  Banana, Beef, Beer, Cake, CakeSlice, Candy, Cherry, Coffee, CookingPot, Cookie, Croissant, CupSoda,
  Dessert, Donut, Drumstick, EggFried, Fish, Flame, Gift, Grape, IceCreamCone, Leaf, Martini, Milk,
  Moon, Nut, Pizza, Popcorn, Salad, Sandwich, Shell, Soup, Sparkles, Sprout, TreePalm, Carrot,
  UtensilsCrossed, Wheat, Wine, Citrus, type LucideIcon, type LucideProps,
} from "lucide-react";
import type { FoodIconKey } from "@/lib/storefront/food-icons";

const ICONS: Record<FoodIconKey, LucideIcon> = {
  coffee: Coffee, cup: CupSoda, milk: Milk, wine: Wine, beer: Beer, cocktail: Martini, juice: Citrus,
  croissant: Croissant, bread: Wheat, cake: Cake, cakeSlice: CakeSlice, cookie: Cookie, donut: Donut,
  candy: Candy, dessert: Dessert, iceCream: IceCreamCone,
  pizza: Pizza, burger: Sandwich, soup: Soup, pot: CookingPot, salad: Salad, chicken: Drumstick,
  meat: Beef, fish: Fish, seafood: Shell, egg: EggFried,
  fruit: Citrus, banana: Banana, cherry: Cherry, grape: Grape, coconut: TreePalm, veg: Carrot,
  greens: Leaf, sprout: Sprout, nut: Nut, spicy: Flame,
  snack: Popcorn, gift: Gift, moon: Moon, sparkle: Sparkles, plate: UtensilsCrossed,
};

/** A thin line icon for a dish or a storefront hero. */
export function FoodIcon({ name, strokeWidth = 1.5, ...rest }: { name?: FoodIconKey } & LucideProps) {
  const Icon = ICONS[name ?? "plate"] ?? UtensilsCrossed;
  return <Icon strokeWidth={strokeWidth} aria-hidden {...rest} />;
}
