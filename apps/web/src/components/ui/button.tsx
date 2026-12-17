import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: "primary" | "outline" | "ghost" | "danger";
  readonly size?: "sm" | "md" | "lg" | "icon";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant = "primary", size = "md", ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[.98]",
          variant === "primary" &&
            "border border-primary bg-primary text-white shadow-sm shadow-blue-500/20 hover:bg-primary-hover",
          variant === "outline" &&
            "border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50",
          variant === "ghost" &&
            "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
          variant === "danger" &&
            "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
          size === "sm" && "h-8 px-3 text-xs",
          size === "md" && "h-10 px-4",
          size === "lg" && "h-11 px-6",
          size === "icon" && "h-10 w-10 p-0",
          className,
        )}
        {...props}
      />
    );
  },
);
