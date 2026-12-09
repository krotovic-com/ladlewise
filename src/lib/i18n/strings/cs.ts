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

  "ui.common.back": "Zpět",

  "ui.nav.label": "Hlavní navigace",
  "ui.nav.home": "Domů",
  "ui.nav.inventory": "Zásoby",
  "ui.nav.recipes": "Recepty",
  "ui.nav.shopping": "Nákup",
  "ui.nav.settings": "Nastavení",
  "ui.nav.soon": "Připravujeme",

  "ui.settings.title": "Nastavení",
  "ui.settings.members.one": "{household} · {count} člen",
  "ui.settings.members.few": "{household} · {count} členové",
  "ui.settings.members.other": "{household} · {count} členů",

  "ui.settings.ai.title": "AI a modely",
  "ui.settings.ai.summary": "Claude · tento měsíc {spent} z {cap}",
  "ui.settings.ai.summary_no_key": "Claude · zatím bez API klíče",
  "ui.settings.ai.key_title": "Anthropic API klíč",
  "ui.settings.ai.key_missing": "Klíč zatím není nastavený",
  "ui.settings.ai.key_verified": "Ověřeno",
  "ui.settings.ai.key_note":
    "Uloženo šifrovaně na serveru. Do prohlížeče se klíč už nikdy nevrací.",
  "ui.settings.ai.key_help":
    "Klíč vytvoříte v Anthropic Console v sekci API Keys. Uložíme ho šifrovaně a do prohlížeče se už nevrátí.",
  "ui.settings.ai.key_change": "Změnit klíč",
  "ui.settings.ai.key_add": "Přidat klíč",
  "ui.settings.ai.key_label": "Nový API klíč",
  "ui.settings.ai.key_placeholder": "sk-ant-…",
  "ui.settings.ai.key_save": "Ověřit a uložit",
  "ui.settings.ai.key_cancel": "Zrušit",
  "ui.settings.ai.key_invalid":
    "Anthropic tento klíč nepřijal. Zkontrolujte ho a zkuste to znovu.",
  "ui.settings.ai.models_title": "Model pro každé použití",
  "ui.settings.ai.slot.vision": "Rozpoznávání fotek a účtenek",
  "ui.settings.ai.slot.recipes": "Návrhy a úpravy receptů",
  "ui.settings.ai.slot.cook_chat": "Asistent při vaření",
  "ui.settings.ai.slot.text": "Párování položek a text",
  "ui.settings.ai.spend_title": "Útrata",
  "ui.settings.ai.usage_link": "Využití",
  "ui.settings.ai.spend_of": "{spent} z {cap}",
  "ui.settings.ai.cap_label": "Měsíční limit",
  "ui.settings.ai.cap_decrease": "Snížit limit",
  "ui.settings.ai.cap_increase": "Zvýšit limit",
  "ui.settings.ai.save_failed": "Uložení se nepovedlo. Zkuste to znovu.",

  "ui.settings.usage.title": "Využití AI",
  "ui.settings.usage.empty": "Tento měsíc zatím žádné dotazy na AI.",
  "ui.settings.usage.calls": "{count}× dotaz",
  "ui.settings.usage.total": "Celkem",
  "ui.settings.usage.use_case.photo_items": "Zásoby z fotek a účtenek",
  "ui.settings.usage.use_case.photo_reconcile": "Kontrola zásob z fotky",
  "ui.settings.usage.use_case.equipment_photo": "Spotřebiče z fotek",
  "ui.settings.usage.use_case.recipe_ideas": "Návrhy receptů",
  "ui.settings.usage.use_case.cook_chat": "Asistent při vaření",
  "ui.settings.usage.use_case.text_parsing": "Párování položek a text",
} as const;

export type UiKey = keyof typeof cs;
export const SOURCE_LANG = "cs";
