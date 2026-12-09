import { escapeHtml, type Email } from "@/lib/email";
import type { Translator } from "@/lib/i18n/store";

/** Builds the localized magic link email. */
export function magicLinkEmail(t: Translator, to: string, url: string): Email {
  const intro = t("ui.email.magic_link.intro");
  const button = t("ui.email.magic_link.button");
  const ignore = t("ui.email.magic_link.ignore");
  const safeUrl = escapeHtml(url);
  return {
    to,
    subject: t("ui.email.magic_link.subject"),
    text: `${intro}\n\n${url}\n\n${ignore}`,
    html: `<div style="font-family:Inter,Arial,sans-serif;color:#2a1d06;font-size:15px;line-height:22px">
<p>${escapeHtml(intro)}</p>
<p><a href="${safeUrl}" style="display:inline-block;background:#1f5c3a;color:#ffffff;padding:14px 20px;border-radius:14px;text-decoration:none;font-weight:600">${escapeHtml(button)}</a></p>
<p style="color:#6b5b3e;font-size:13px">${escapeHtml(ignore)}</p>
</div>`,
  };
}
