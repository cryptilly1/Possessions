"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { EyeIcon, FlameIcon, GhostIcon, Loader2Icon, SkullIcon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <FlameIcon className="size-4" />
        ),
        info: (
          <GhostIcon className="size-4" />
        ),
        warning: (
          <EyeIcon className="size-4" />
        ),
        error: (
          <SkullIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "haunt-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
