import { Suspense } from "react";
import { PasskeyPrompt } from "@/features/account/passkey-prompt";
import { userHasPasskey } from "@/features/account/queries";
import { SignOutButton } from "@/features/account/sign-out-button";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

async function Home() {
  const [t, user] = await Promise.all([getT(), requireUser()]);
  const hasPasskey = await userHasPasskey(user.id);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <h1 className="font-display text-display font-bold">
        {t("ui.home.greeting", { name: user.name })}
      </h1>
      {!hasPasskey && (
        <PasskeyPrompt
          strings={{
            title: t("ui.passkey_prompt.title"),
            body: t("ui.passkey_prompt.body"),
            add: t("ui.passkey_prompt.add"),
            later: t("ui.passkey_prompt.later"),
            failed: t("ui.passkey_prompt.failed"),
          }}
        />
      )}
      <p className="text-body text-ink-muted" data-testid="coming-soon">
        {t("ui.home.coming_soon")}
      </p>
      <div className="mt-auto">
        <SignOutButton label={t("ui.account.sign_out")} />
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-12 pb-8">
      <Suspense>
        <Home />
      </Suspense>
    </main>
  );
}
