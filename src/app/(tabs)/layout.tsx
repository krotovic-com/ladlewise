import { Suspense } from "react";
import { AppTabs } from "@/components/app-tabs";

/** Screens with the bottom tab bar. */
export default function TabsLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex flex-1 flex-col">{children}</div>
      <Suspense>
        <AppTabs />
      </Suspense>
    </div>
  );
}
