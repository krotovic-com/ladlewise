import "server-only";

import { currentLang } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/store";
import type { ExpiryStrings } from "./expiry";

export function expiryStrings(t: Translator): ExpiryStrings {
  return {
    expired: t("ui.inventory.expiry.expired"),
    today: t("ui.inventory.expiry.today"),
    tomorrow: t("ui.inventory.expiry.tomorrow"),
    daysFew: t("ui.inventory.expiry.days_few"),
    daysOther: t("ui.inventory.expiry.days_other"),
    inDaysFew: t("ui.inventory.expiry.in_days_few"),
    inDaysOther: t("ui.inventory.expiry.in_days_other"),
    until: t("ui.inventory.expiry.until"),
    long: t("ui.inventory.expiry.long"),
  };
}

export function locationStrings(t: Translator) {
  return {
    fridge: t("ui.inventory.location.fridge"),
    freezer: t("ui.inventory.location.freezer"),
    pantry: t("ui.inventory.location.pantry"),
  };
}

export function itemSheetStrings(t: Translator) {
  return {
    addedOn: t("ui.inventory.item.added_on"),
    usedSome: t("ui.inventory.item.used_some"),
    usedUp: t("ui.inventory.item.used_up"),
    thrownAway: t("ui.inventory.item.thrown_away"),
    quantity: t("ui.inventory.item.quantity"),
    quantityPlaceholder: t("ui.inventory.item.quantity_placeholder"),
    location: t("ui.inventory.item.location"),
    expiry: t("ui.inventory.item.expiry"),
    expiryAi: t("ui.inventory.item.expiry_ai"),
    expiryUser: t("ui.inventory.item.expiry_user"),
    expiryNone: t("ui.inventory.item.expiry_none"),
    expiryAdd: t("ui.inventory.item.expiry_add"),
    leftPrompt: t("ui.inventory.item.left_prompt"),
    save: t("ui.inventory.item.save"),
    cancel: t("ui.inventory.item.cancel"),
    rename: t("ui.inventory.item.rename"),
    name: t("ui.inventory.item.name"),
    less: t("ui.inventory.item.less"),
    more: t("ui.inventory.item.more"),
    failed: t("ui.inventory.item.failed"),
  };
}
export type ItemSheetStrings = ReturnType<typeof itemSheetStrings>;
export type LocationStrings = ReturnType<typeof locationStrings>;

/** Lens and zoom buttons on the camera screen. */
export function lensStrings(t: Translator) {
  return {
    lang: currentLang(),
    lens: t("ui.camera.lens"),
    zoom: t("ui.camera.zoom"),
    kinds: {
      ultra: t("ui.camera.lens.ultra"),
      main: t("ui.camera.lens.main"),
      tele: t("ui.camera.lens.tele"),
      multi: t("ui.camera.lens.multi"),
    },
  };
}

/** The drag-and-drop area that replaces the camera on desktops. */
export function dropStrings(t: Translator) {
  return {
    title: t("ui.camera.drop_title"),
    hint: t("ui.camera.drop_hint"),
  };
}

export function inventoryViewStrings(t: Translator) {
  return {
    title: t("ui.inventory.title"),
    search: t("ui.inventory.search"),
    searchPlaceholder: t("ui.inventory.search_placeholder"),
    filterAll: t("ui.inventory.filter.all"),
    filterFridge: t("ui.inventory.filter.fridge"),
    filterFreezer: t("ui.inventory.filter.freezer"),
    filterPantry: t("ui.inventory.filter.pantry"),
    useSoon: t("ui.inventory.section.use_soon"),
    empty: t("ui.inventory.empty"),
    noMatch: t("ui.inventory.no_match"),
    add: t("ui.inventory.add"),
    close: t("ui.inventory.item.close"),
    check: t("ui.inventory.check.link"),
    expiry: expiryStrings(t),
    locations: locationStrings(t),
    sheet: itemSheetStrings(t),
  };
}
export type InventoryViewStrings = ReturnType<typeof inventoryViewStrings>;

export function addStrings(t: Translator) {
  return {
    title: t("ui.inventory.add.title"),
    back: t("ui.common.back"),
    textLabel: t("ui.inventory.add.text_label"),
    textPlaceholder: t("ui.inventory.add.text_placeholder"),
    textHelp: t("ui.inventory.add.text_help"),
    process: t("ui.inventory.add.process"),
    failed: t("ui.inventory.add.failed"),
    reviewTitle: t("ui.inventory.review.title"),
    foundOne: t("ui.inventory.review.found.one"),
    foundFew: t("ui.inventory.review.found.few"),
    foundOther: t("ui.inventory.review.found.other"),
    hints: {
      ai: t("ui.inventory.review.hint_ai"),
      no_key: t("ui.inventory.review.hint_no_key"),
      budget_exceeded: t("ui.inventory.review.hint_budget_exceeded"),
      failed: t("ui.inventory.review.hint_failed"),
    },
    review: {
      uncertain: t("ui.inventory.review.uncertain"),
      verify: t("ui.inventory.review.verify"),
      include: t("ui.inventory.review.include"),
      manual: t("ui.inventory.review.manual"),
      newItem: t("ui.inventory.review.new_item"),
      done: t("ui.inventory.review.done"),
      remove: t("ui.inventory.review.remove"),
      empty: t("ui.inventory.review.empty"),
      saveOne: t("ui.inventory.review.save.one"),
      saveFew: t("ui.inventory.review.save.few"),
      saveOther: t("ui.inventory.review.save.other"),
      saveFailed: t("ui.inventory.review.save_failed"),
      name: t("ui.inventory.item.name"),
      quantity: t("ui.inventory.item.quantity"),
      quantityPlaceholder: t("ui.inventory.item.quantity_placeholder"),
      location: t("ui.inventory.item.location"),
      expiry: t("ui.inventory.item.expiry"),
      expiryAdd: t("ui.inventory.item.expiry_add"),
    },
  };
}

export function photoStrings(t: Translator) {
  const add = addStrings(t);
  return {
    title: t("ui.inventory.photo.title"),
    close: t("ui.inventory.photo.close"),
    modeLabel: t("ui.inventory.photo.mode_label"),
    modes: {
      fridge: t("ui.inventory.photo.mode.fridge"),
      receipt: t("ui.inventory.photo.mode.receipt"),
    },
    gallery: t("ui.inventory.photo.gallery"),
    drop: dropStrings(t),
    lens: lensStrings(t),
    shutter: t("ui.inventory.photo.shutter"),
    done: t("ui.inventory.photo.done"),
    typeInstead: t("ui.inventory.photo.type_instead"),
    checkLink: t("ui.inventory.check.link"),
    aim: {
      fridge: t("ui.inventory.photo.aim.fridge"),
      receipt: t("ui.inventory.photo.aim.receipt"),
    },
    working: t("ui.inventory.photo.working"),
    nothing: t("ui.inventory.photo.nothing"),
    failed: t("ui.inventory.photo.failed"),
    tooLarge: t("ui.inventory.photo.too_large"),
    budgetExceeded: t("ui.inventory.photo.budget_exceeded"),
    noCamera: t("ui.inventory.photo.no_camera"),
    back: add.back,
    review: {
      ...add.review,
      saveOne: t("ui.inventory.scan.save.one"),
      saveFew: t("ui.inventory.scan.save.few"),
      saveOther: t("ui.inventory.scan.save.other"),
    },
    scan: {
      steps: t("ui.inventory.scan.steps"),
      stepNames: [
        t("ui.inventory.scan.step.photos"),
        t("ui.inventory.scan.step.recognize"),
        t("ui.inventory.scan.step.approve"),
      ],
      aimFirst: t("ui.inventory.scan.aim.first"),
      aimNext: t("ui.inventory.scan.aim.next"),
      aimMore: t("ui.inventory.scan.aim.more"),
      aimClose: t("ui.inventory.scan.aim.close"),
      roundLabel: t("ui.inventory.scan.round_label"),
      toItems: t("ui.inventory.scan.to_items"),
      round: t("ui.inventory.scan.round"),
      photos: {
        one: t("ui.inventory.scan.photos.one"),
        few: t("ui.inventory.scan.photos.few"),
        other: t("ui.inventory.scan.photos.other"),
      },
      found: {
        one: t("ui.inventory.scan.found.one"),
        few: t("ui.inventory.scan.found.few"),
        other: t("ui.inventory.scan.found.other"),
      },
      title: t("ui.inventory.scan.title"),
      hintWorking: t("ui.inventory.scan.hint_working"),
      hintUnsure: t("ui.inventory.scan.hint_unsure"),
      hintReady: t("ui.inventory.scan.hint_ready"),
      unsure: t("ui.inventory.scan.unsure"),
      unsureHint: t("ui.inventory.scan.unsure_hint"),
      addPhoto: t("ui.inventory.scan.add_photo"),
      addPhotoButton: t("ui.inventory.scan.add_photo_button"),
      addPhotoLabel: t("ui.inventory.scan.add_photo_label"),
      photoAlt: t("ui.inventory.scan.photo_alt"),
      continue: t("ui.inventory.scan.continue"),
      back: t("ui.inventory.scan.back"),
      approveTitle: t("ui.inventory.scan.approve_title"),
      discard: t("ui.inventory.scan.discard"),
      added: {
        one: t("ui.inventory.scan.added.one"),
        few: t("ui.inventory.scan.added.few"),
        other: t("ui.inventory.scan.added.other"),
      },
      undo: t("ui.inventory.scan.undo"),
    },
    matches: {
      newItems: t("ui.inventory.scan.new"),
      have: t("ui.inventory.scan.have"),
      haveDetail: t("ui.inventory.scan.have_detail"),
      choice: t("ui.inventory.scan.choice"),
      merge: t("ui.inventory.scan.merge"),
      separate: t("ui.inventory.scan.separate"),
      skip: t("ui.inventory.scan.skip"),
    },
  };
}
export type PhotoStrings = ReturnType<typeof photoStrings>;

export function checkStrings(t: Translator) {
  const photo = photoStrings(t);
  return {
    title: t("ui.inventory.check.title"),
    close: photo.close,
    placeLabel: t("ui.inventory.check.place_label"),
    gallery: photo.gallery,
    drop: photo.drop,
    lens: photo.lens,
    shutter: photo.shutter,
    done: photo.done,
    aim: t("ui.inventory.check.aim"),
    takenOne: t("ui.inventory.check.taken.one"),
    takenFew: t("ui.inventory.check.taken.few"),
    takenOther: t("ui.inventory.check.taken.other"),
    uploading: t("ui.inventory.check.uploading"),
    working: t("ui.inventory.check.working"),
    failed: photo.failed,
    tooLarge: photo.tooLarge,
    budgetExceeded: photo.budgetExceeded,
    noCamera: photo.noCamera,
    back: photo.back,
    reviewTitle: t("ui.inventory.check.review_title"),
    reviewHint: t("ui.inventory.check.review_hint"),
    gone: t("ui.inventory.check.gone"),
    goneDetail: t("ui.inventory.check.gone_detail"),
    changed: t("ui.inventory.check.changed"),
    added: t("ui.inventory.check.added"),
    nothing: t("ui.inventory.check.nothing"),
    save: t("ui.inventory.check.save"),
    backToInventory: t("ui.inventory.check.back_to_inventory"),
    toggle: t("ui.inventory.check.toggle"),
  };
}
export type CheckStrings = ReturnType<typeof checkStrings>;
