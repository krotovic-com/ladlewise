import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { SignInSheet } from "./sign-in-sheet";

async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const [t, user, params] = await Promise.all([
    getT(),
    getCurrentUser(),
    searchParams,
  ]);
  if (user) redirect("/");

  return (
    <>
      <section className="flex flex-1 flex-col gap-4 px-7 pt-24 pb-8">
        <div className="w-fit rounded-[28px] bg-white p-2.5">
          <Image
            src="/brand/logo-mark.svg"
            alt=""
            width={80}
            height={80}
            priority
          />
        </div>
        <h1 className="font-display text-display font-bold">
          {t("ui.app.name")}
        </h1>
        <p className="text-body" data-testid="tagline">
          {t("ui.app.tagline")}
        </p>
      </section>
      <SignInSheet
        linkError={params.error ? t("ui.sign_in.link_invalid") : null}
        strings={{
          title: t("ui.sign_in.title"),
          subtitle: t("ui.sign_in.subtitle"),
          passkey: t("ui.sign_in.passkey"),
          emailLink: t("ui.sign_in.email_link"),
          inviteOnly: t("ui.sign_in.invite_only"),
          emailLabel: t("ui.sign_in.email_label"),
          emailPlaceholder: t("ui.sign_in.email_placeholder"),
          sendLink: t("ui.sign_in.send_link"),
          back: t("ui.sign_in.back"),
          linkSent: t("ui.sign_in.link_sent"),
          passkeyFailed: t("ui.sign_in.passkey_failed"),
          errorGeneric: t("ui.sign_in.error_generic"),
        }}
      />
    </>
  );
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <main className="bg-turmeric flex min-h-dvh flex-col">
      <Suspense>
        <SignIn {...props} />
      </Suspense>
    </main>
  );
}
