import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "warning";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 border font-medium whitespace-nowrap select-none transition-[color,background-color,border-color,transform] duration-[160ms] ease-out active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50";

// Swiss grid buttons: square, inverted ink. Emerald stays reserved for data.
const variants: Record<Variant, string> = {
  primary: "border-ink bg-ink text-paper hover:border-ink-2 hover:bg-ink-2",
  secondary: "border-ink bg-transparent text-ink hover:bg-ink hover:text-paper",
  ghost: "border-transparent text-ink-2 hover:text-ink",
  danger: "border-critical bg-critical text-paper hover:opacity-90",
  warning: "border-caution bg-caution text-paper hover:opacity-90",
};

// Every size keeps the 44px minimum tap target on touch screens (spec 2.1).
const sizes: Record<Size, string> = {
  sm: "min-h-11 px-3 text-sm md:min-h-9",
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-6 text-base",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
