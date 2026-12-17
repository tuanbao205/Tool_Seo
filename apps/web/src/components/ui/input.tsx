import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly icon?: ReactNode;
  readonly rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, icon, rightElement, ...props },
  ref,
) {
  return (
    <div className="relative flex w-full items-center">
      {icon ? (
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
          {icon}
        </span>
      ) : null}
      <input
        ref={ref}
        className={cn(
          "h-10 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900 transition-all placeholder:text-slate-400 hover:bg-white focus:border-primary focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-50",
          icon && "pl-10",
          rightElement && "pr-10",
          className,
        )}
        {...props}
      />
      {rightElement ? (
        <span className="absolute inset-y-0 right-3.5 flex items-center">
          {rightElement}
        </span>
      ) : null}
    </div>
  );
});
