import * as RT from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";
import { Button, type ButtonProps } from "./Button";
import { forwardRef } from "react";

export const TooltipProvider = RT.Provider;

export function Tooltip({
  content,
  shortcut,
  children,
  side = "bottom",
}: {
  content: ReactNode;
  shortcut?: string;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}) {
  return (
    <RT.Root delayDuration={350}>
      <RT.Trigger asChild>{children}</RT.Trigger>
      <RT.Portal>
        <RT.Content
          side={side}
          sideOffset={6}
          className="z-50 flex items-center gap-2 rounded-md bg-fg px-2 py-1 text-xs font-medium text-bg shadow-lg"
        >
          {content}
          {shortcut && <kbd className="font-sans text-[11px] opacity-60">{shortcut}</kbd>}
        </RT.Content>
      </RT.Portal>
    </RT.Root>
  );
}

interface IconButtonProps extends ButtonProps {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, shortcut, side, size = "icon", ...props }, ref) => (
    <Tooltip content={label} shortcut={shortcut} side={side}>
      <Button ref={ref} size={size} aria-label={label} {...props} />
    </Tooltip>
  ),
);
IconButton.displayName = "IconButton";
