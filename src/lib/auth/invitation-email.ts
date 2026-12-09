import { escapeHtml, type Email } from "@/lib/email";
import type { Translator } from "@/lib/i18n/store";

/** Builds the localized household invitation email. */
export function invitationEmail(
  t: Translator,
  to: string,
  url: string,
  inviter: string,
  household: string,
): Email {
  const intro = t("ui.email.invitation.intro", { inviter, household });
  const button = t("ui.email.invitation.button");
  const ignore = t("ui.email.invitation.ignore");
  const safeUrl = escapeHtml(url);
  return {
    to,
    subject: t("ui.email.invitation.subject", { inviter }),
    text: `${intro}\n\n${url}\n\n${ignore}`,
    html: `<div style="font-family:Inter,Arial,sans-serif;color:#2a1d06;font-size:15px;line-height:22px">
<p>${escapeHtml(intro)}</p>
<p><a href="${safeUrl}" style="display:inline-block;background:#1f5c3a;color:#ffffff;padding:14px 20px;border-radius:14px;text-decoration:none;font-weight:600">${escapeHtml(button)}</a></p>
<p style="color:#6b5b3e;font-size:13px">${escapeHtml(ignore)}</p>
</div>`,
  };
}
