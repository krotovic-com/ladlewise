/**
 * Czech UI strings, the source of truth for `ui.*` keys. They are written to
 * the `translations` table with origin `seed` on every migrate run. Rows that
 * were edited later (origin `user`) are left alone.
 */
export const cs = {
  "ui.app.name": "Ladlewise",
  "ui.app.tagline":
    "Vaříte z toho, co máte doma. AI hlídá zásoby, navrhne recept a provede vás vařením krok za krokem.",
  "ui.home.coming_soon":
    "Brzy tu najdete své zásoby, recepty a nákupní seznam.",
  "ui.home.greeting": "Dobrý den, {name}!",
  "ui.common.loading": "Načítání…",

  "ui.sign_in.title": "Přihlášení",
  "ui.sign_in.subtitle":
    "Bez hesel. Použijte passkey z telefonu nebo počítače.",
  "ui.sign_in.passkey": "Přihlásit se pomocí passkey",
  "ui.sign_in.email_link": "Poslat odkaz na e-mail",
  "ui.sign_in.invite_only":
    "Registrace je zatím jen na pozvánku do domácnosti.",
  "ui.sign_in.email_label": "E-mail",
  "ui.sign_in.email_placeholder": "vas@email.cz",
  "ui.sign_in.send_link": "Poslat odkaz",
  "ui.sign_in.back": "Zpět",
  "ui.sign_in.link_sent":
    "Pokud k adrese {email} patří účet, poslali jsme na ni odkaz pro přihlášení. Platí 10 minut.",
  "ui.sign_in.passkey_failed":
    "Přihlášení pomocí passkey se nepovedlo. Zkuste to znovu, nebo si pošlete odkaz na e-mail.",
  "ui.sign_in.link_invalid":
    "Odkaz pro přihlášení už neplatí. Pošlete si nový.",
  "ui.sign_in.error_generic": "Něco se pokazilo. Zkuste to prosím znovu.",

  "ui.email.magic_link.subject": "Přihlášení do Ladlewise",
  "ui.email.magic_link.intro":
    "Pro přihlášení do Ladlewise použijte odkaz níže. Platí 10 minut a funguje jen jednou.",
  "ui.email.magic_link.button": "Přihlásit se",
  "ui.email.magic_link.ignore":
    "Pokud jste o přihlášení nežádali, můžete tento e-mail ignorovat.",

  "ui.passkey_prompt.title": "Přidejte si passkey",
  "ui.passkey_prompt.body": "Příště se přihlásíte jedním dotykem, bez e-mailu.",
  "ui.passkey_prompt.add": "Přidat passkey",
  "ui.passkey_prompt.later": "Teď ne",
  "ui.passkey_prompt.failed": "Passkey se nepodařilo přidat. Zkuste to znovu.",

  "ui.account.sign_out": "Odhlásit se",
} as const;

export type UiKey = keyof typeof cs;
export const SOURCE_LANG = "cs";
