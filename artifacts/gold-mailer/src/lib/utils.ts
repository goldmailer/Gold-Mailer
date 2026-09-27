import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function roundMoney(val: any): number {
  const num = typeof val === "number" ? val : parseFloat(String(val || 0));
  if (isNaN(num)) return 0;
  return Math.round(num * 100) / 100;
}

if (typeof window !== "undefined") {
  (window as any).roundMoney = roundMoney;
}
if (typeof globalThis !== "undefined") {
  (globalThis as any).roundMoney = roundMoney;
}
