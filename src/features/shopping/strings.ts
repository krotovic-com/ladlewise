import "server-only";

import {
  dropStrings,
  lensStrings,
  locationStrings,
} from "@/features/inventory/strings";
import type { Translator } from "@/lib/i18n/store";

export function shoppingStrings(t: Translator) {
  return {
    title: t("ui.shopping.title"),
    count: {
      one: t("ui.shopping.count.one"),
      few: t("ui.shopping.count.few"),
      other: t("ui.shopping.count.other"),
    },
    more: t("ui.shopping.more"),
    clearBought: t("ui.shopping.clear_bought"),
    scanTitle: t("ui.shopping.scan.title"),
    scanText: t("ui.shopping.scan.text"),
    scanCta: t("ui.shopping.scan.cta"),
    add: t("ui.shopping.add"),
    addPlaceholder: t("ui.shopping.add_placeholder"),
    sections: {
      recipe: t("ui.shopping.section.recipe"),
      staple: t("ui.shopping.section.staple"),
      manual: t("ui.shopping.section.manual"),
    },
    reasons: {
      ran_out: t("ui.shopping.reason.ran_out"),
      running_low: t("ui.shopping.reason.running_low"),
      regular: t("ui.shopping.reason.regular"),
    },
    empty: t("ui.shopping.empty"),
    tick: t("ui.shopping.tick"),
    quantity: t("ui.shopping.item.quantity"),
    quantityPlaceholder: t("ui.shopping.item.quantity_placeholder"),
    save: t("ui.shopping.item.save"),
    remove: t("ui.shopping.item.remove"),
    failed: t("ui.shopping.failed"),
  };
}
export type ShoppingStrings = ReturnType<typeof shoppingStrings>;

export function scanStrings(t: Translator) {
  return {
    title: t("ui.shopping.camera.title"),
    close: t("ui.inventory.photo.close"),
    gallery: t("ui.inventory.photo.gallery"),
    drop: dropStrings(t),
    lens: lensStrings(t),
    shutter: t("ui.inventory.photo.shutter"),
    done: t("ui.inventory.photo.done"),
    aim: t("ui.shopping.camera.aim"),
    noCamera: t("ui.inventory.photo.no_camera"),
    taken: {
      one: t("ui.shopping.camera.taken.one"),
      few: t("ui.shopping.camera.taken.few"),
      other: t("ui.shopping.camera.taken.other"),
    },
    uploading: t("ui.shopping.camera.uploading"),
    working: t("ui.shopping.camera.working"),
    failed: t("ui.shopping.camera.failed"),
    tooLarge: t("ui.inventory.photo.too_large"),
    budgetExceeded: t("ui.inventory.photo.budget_exceeded"),
    nothing: t("ui.shopping.review.nothing"),
    back: t("ui.common.back"),
    reviewTitle: t("ui.shopping.review.title"),
    eyebrowShop: t("ui.shopping.review.eyebrow_shop"),
    eyebrow: t("ui.shopping.review.eyebrow"),
    hint: t("ui.shopping.review.hint"),
    matched: t("ui.shopping.review.matched"),
    added: t("ui.shopping.review.added"),
    remaining: t("ui.shopping.review.remaining"),
    onReceipt: t("ui.shopping.review.on_receipt"),
    notFound: t("ui.shopping.review.not_found"),
    location: t("ui.shopping.review.location"),
    retention: t("ui.shopping.review.retention"),
    confirm: t("ui.shopping.review.confirm"),
    tick: t("ui.shopping.tick"),
    saveFailed: t("ui.shopping.failed"),
    locations: locationStrings(t),
  };
}
export type ScanStrings = ReturnType<typeof scanStrings>;
