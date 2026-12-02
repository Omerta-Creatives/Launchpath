"use client";

import { cn } from "@/lib/utils";

const STEP_LABELS = ["Personal", "Education", "Skills", "Experience", "Achievements"];

export function StepProgress({
  step,
  totalSteps,
  onStepClick,
}: {
  step: number;
  totalSteps: number;
  onStepClick?: (nextStep: number) => void;
}) {
  return (
    <nav aria-label="Resume sections" className="flex items-center gap-2">
      {Array.from({ length: totalSteps }).map((_, i) => {
        const index = i + 1;
        const active = index === step;
        const done = index < step;

        return (
          <button
            key={index}
            type="button"
            disabled={!onStepClick}
            onClick={() => onStepClick?.(index)}
            aria-current={active ? "step" : undefined}
            className={cn(
              "group flex flex-1 flex-col items-center gap-1.5 text-left transition-opacity",
              onStepClick ? "cursor-pointer hover:opacity-90" : "cursor-default"
            )}
          >
            <div
              className={cn(
                "h-1.5 w-full rounded-full transition-colors",
                active
                  ? "bg-primary"
                  : done
                    ? "bg-primary/60 group-hover:bg-primary/80"
                    : "bg-muted group-hover:bg-muted-foreground/30"
              )}
            />
            <span
              className={cn(
                "hidden text-[11px] transition-colors sm:block",
                active
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground group-hover:text-foreground"
              )}
            >
              <span className="mr-1 font-mono text-[10px] opacity-70">0{index}</span>
              {STEP_LABELS[i]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
