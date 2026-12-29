"use client";

import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps,
} from "next-themes";

export function ThemeProvider(props: ThemeProviderProps) {
  return (
    <NextThemesProvider
      {...props}
      // The bootstrap runs from server HTML. Client mounts use the provider's
      // effects instead; React cannot execute scripts it creates on the client.
      scriptProps={{
        ...props.scriptProps,
        type: typeof window === "undefined" ? "text/javascript" : "text/plain",
      }}
    />
  );
}
