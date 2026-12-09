import { Suspense } from "react";
import { AppSideNav, AppTabs } from "@/components/app-tabs";

/**
 * The app shell: bottom tab bar on phones, nav rail on tablets and a
 * sidebar on desktops (Figma pages Mobil, Tablet, Desktop).
 */
export default function TabsLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Suspense
        fallback={
          <div className="bg-cream border-line hidden w-24 shrink-0 border-r md:block xl:w-62" />
        }
      >
        <AppSideNav />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      <Suspense>
        <AppTabs />
      </Suspense>
    </div>
  );
}
