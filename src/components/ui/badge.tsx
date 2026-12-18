import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-muted text-muted-foreground",
      accent: "bg-accent-soft text-accent",
      easy: "bg-easy/12 text-easy",
      medium: "bg-medium/14 text-medium",
      hard: "bg-hard/12 text-hard",
      success: "bg-success/12 text-success",
      warning: "bg-warning/14 text-warning",
      danger: "bg-danger/12 text-danger",
      info: "bg-info/12 text-info",
      mastered: "bg-mastered/14 text-mastered",
      outline: "border text-muted-foreground",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
