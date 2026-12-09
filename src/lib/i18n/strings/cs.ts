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
  "ui.inventory.title": "Zásoby",
  "ui.inventory.search": "Hledat v zásobách",
  "ui.inventory.search_placeholder": "Hledat…",
  "ui.inventory.filter.all": "Vše · {count}",
  "ui.inventory.filter.fridge": "Lednice · {count}",
  "ui.inventory.filter.freezer": "Mrazák · {count}",
  "ui.inventory.filter.pantry": "Spíž · {count}",
  "ui.inventory.location.fridge": "Lednice",
  "ui.inventory.location.freezer": "Mrazák",
  "ui.inventory.location.pantry": "Spíž",
  "ui.inventory.section.use_soon": "Spotřebujte brzy",
  "ui.inventory.empty": "Zásoby jsou zatím prázdné. Přidejte, co máte doma.",
  "ui.inventory.no_match": "Nic takového v zásobách není.",
  "ui.inventory.add": "Přidat",
  "ui.inventory.expiry.expired": "prošlé",
  "ui.inventory.expiry.today": "dnes",
  "ui.inventory.expiry.tomorrow": "zítra",
  "ui.inventory.expiry.days_few": "{count} dny",
  "ui.inventory.expiry.days_other": "{count} dní",
  "ui.inventory.expiry.in_days_few": "za {count} dny",
  "ui.inventory.expiry.in_days_other": "za {count} dní",
  "ui.inventory.expiry.until": "do {date}",
  "ui.inventory.expiry.long": "dlouho",
  "ui.inventory.item.added_on": "{location} · přidáno {date}",
  "ui.inventory.item.used_some": "Použil(a) část",
  "ui.inventory.item.used_up": "Spotřebováno",
  "ui.inventory.item.thrown_away": "Vyhozeno",
  "ui.inventory.item.quantity": "Množství",
  "ui.inventory.item.quantity_placeholder": "např. půlka",
  "ui.inventory.item.location": "Místo",
  "ui.inventory.item.expiry": "Spotřebovat do",
  "ui.inventory.item.expiry_ai": "Odhad AI · klepnutím změníte",
  "ui.inventory.item.expiry_user": "Vaše datum · klepnutím změníte",
  "ui.inventory.item.expiry_none": "Bez data · klepnutím přidáte",
  "ui.inventory.item.expiry_add": "Přidat datum",
  "ui.inventory.item.left_prompt": "Kolik zbývá?",
  "ui.inventory.item.save": "Uložit",
  "ui.inventory.item.cancel": "Zrušit",
  "ui.inventory.item.rename": "Přejmenovat",
  "ui.inventory.item.name": "Název",
  "ui.inventory.item.close": "Zavřít",
  "ui.inventory.item.less": "Méně",
  "ui.inventory.item.more": "Více",
  "ui.inventory.item.failed": "Změnu se nepodařilo uložit. Zkuste to znovu.",

  "ui.inventory.add.title": "Přidat do zásob",
  "ui.inventory.add.text_label": "Co přibylo?",
  "ui.inventory.add.text_placeholder":
    "Např. mléko, 6 vajec, kuřecí prsa 500 g, půl bochníku chleba",
  "ui.inventory.add.text_help":
    "Pište jednoduše a oddělujte čárkou nebo novým řádkem. AI z toho udělá položky i s odhadem trvanlivosti.",
  "ui.inventory.add.process": "Pokračovat",
  "ui.inventory.add.failed": "Text se nepodařilo zpracovat. Zkuste to znovu.",

  "ui.inventory.review.title": "Kontrola položek",
  "ui.inventory.review.found.one": "Z textu · {count} položka",
  "ui.inventory.review.found.few": "Z textu · {count} položky",
  "ui.inventory.review.found.other": "Z textu · {count} položek",
  "ui.inventory.review.hint_ai":
    "Zkontrolujte, co AI rozpoznala. Klepnutím upravíte název, množství nebo místo.",
  "ui.inventory.review.hint_no_key":
    "AI zatím není nastavená, text jsme jen rozdělili. Doplňte množství a datum, nebo si v Nastavení přidejte API klíč.",
  "ui.inventory.review.hint_budget_exceeded":
    "Měsíční limit pro AI je vyčerpaný, text jsme jen rozdělili. Zkontrolujte položky.",
  "ui.inventory.review.hint_failed":
    "AI teď neodpověděla, text jsme jen rozdělili. Zkontrolujte položky.",
  "ui.inventory.review.uncertain": "AI si není jistá – potvrďte",
  "ui.inventory.review.verify": "Ověřit",
  "ui.inventory.review.include": "Uložit položku {name}",
  "ui.inventory.review.manual": "+ Ručně",
  "ui.inventory.review.new_item": "Nová položka",
  "ui.inventory.review.done": "Hotovo",
  "ui.inventory.review.remove": "Odebrat",
  "ui.inventory.review.empty": "Žádné položky. Přidejte je ručně.",
  "ui.inventory.review.save.one": "Uložit {count} položku",
  "ui.inventory.review.save.few": "Uložit {count} položky",
  "ui.inventory.review.save.other": "Uložit {count} položek",
  "ui.inventory.review.save_failed":
    "Položky se nepodařilo uložit. Zkuste to znovu.",

  "ui.inventory.photo.title": "Vyfotit zásoby",
  "ui.inventory.photo.close": "Zavřít fotoaparát",
  "ui.inventory.photo.mode_label": "Co fotíte",
  "ui.inventory.photo.mode.fridge": "Lednice / police",
  "ui.inventory.photo.mode.receipt": "Účtenka",
  "ui.inventory.photo.gallery": "Vybrat z galerie",
  "ui.inventory.photo.shutter": "Vyfotit",
  "ui.inventory.photo.done": "Hotovo",
  "ui.inventory.photo.type_instead": "Napsat ručně",
  "ui.inventory.photo.aim.fridge": "Namiřte na otevřenou lednici nebo polici",
  "ui.inventory.photo.aim.receipt": "Vyfoťte celou účtenku, i delší",
  "ui.inventory.photo.working": "Rozpoznávám…",
  "ui.inventory.photo.found.one":
    "Rozpoznána {count} položka · můžete přidat další fotku",
  "ui.inventory.photo.found.few":
    "Rozpoznány {count} položky · můžete přidat další fotku",
  "ui.inventory.photo.found.other":
    "Rozpoznáno {count} položek · můžete přidat další fotku",
  "ui.inventory.photo.nothing":
    "AI na fotce nic nenašla. Zkuste to z jiného úhlu.",
  "ui.inventory.photo.failed":
    "Fotku se nepodařilo zpracovat. Zkuste to znovu.",
  "ui.inventory.photo.too_large": "Fotka je moc velká. Zkuste jinou.",
  "ui.inventory.photo.budget_exceeded":
    "Měsíční limit pro AI je vyčerpaný. Položky můžete napsat ručně.",
  "ui.inventory.photo.no_camera":
    "Fotoaparát se nepodařilo spustit. Vyberte fotku z galerie.",
  "ui.inventory.photo.no_key_title": "Fotky potřebují AI",
  "ui.inventory.photo.no_key":
    "Pro rozpoznání zásob z fotek si v Nastavení přidejte API klíč Claude. Zatím můžete zásoby napsat ručně.",
  "ui.inventory.photo.open_settings": "Otevřít nastavení AI",
  "ui.inventory.photo.review.one": "Z fotek · {count} položka",
  "ui.inventory.photo.review.few": "Z fotek · {count} položky",
  "ui.inventory.photo.review.other": "Z fotek · {count} položek",
  "ui.inventory.photo.review.hint":
    "Zkontrolujte, co AI na fotkách poznala. Klepnutím upravíte název, množství nebo místo.",
} as const;

export type UiKey = keyof typeof cs;
export const SOURCE_LANG = "cs";
