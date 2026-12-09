"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { clearOfflinePages } from "@/features/pwa/service-worker";
import { authClient } from "@/lib/auth/client";

export function SignOutButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await authClient.signOut();
        clearOfflinePages();
        router.replace("/sign-in");
      }}
    >
      {label}
    </Button>
  );
}
