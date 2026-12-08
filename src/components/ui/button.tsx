import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "warning";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full border font-semibold whitespace-nowrap select-none transition-[color,background-color,border-color,box-shadow,filter,transform] duration-[160ms] ease-out active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50";

// Swiss grid buttons: square, inverted ink. Emerald stays reserved for data.
const variants: Record<Variant, string> = {
  primary:
    "border-transparent bg-(image:--a-grad) bg-ink text-white shadow-[0_6px_20px_rgb(124_58_237/0.28)] hover:shadow-[0_10px_28px_rgb(124_58_237/0.4)] hover:brightness-105",
  secondary:
    "border-[color:var(--a-tint-border,var(--l-rule-strong))] bg-[color:var(--a-glass,transparent)] text-ink hover:border-[#7c3aed] hover:text-[color:var(--a-accent,var(--l-ink))]",
  ghost: "border-transparent text-ink-2 hover:bg-[color:var(--a-tint,transparent)] hover:text-ink",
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
