import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Junta classes do Tailwind sem conflito.
 * Ex.: cn("px-2", condicao && "px-4") → "px-4"
 */
export function cn(...classes: ClassValue[]): string {
  return twMerge(clsx(classes));
}
