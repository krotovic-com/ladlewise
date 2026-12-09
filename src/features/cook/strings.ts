import "server-only";

import { unitStrings } from "@/features/recipes/strings";
import type { Translator } from "@/lib/i18n/store";

export function cookStrings(t: Translator) {
  return {
    close: t("ui.cook.close"),
    awake: t("ui.cook.awake"),
    progress: t("ui.cook.progress"),
    table: {
      label: t("ui.cook.table.label"),
      title: t("ui.cook.table.title"),
      hint: t("ui.cook.table.hint"),
      ingredients: t("ui.cook.table.ingredients"),
      equipment: t("ui.cook.table.equipment"),
      ready: t("ui.cook.table.ready"),
      got: t("ui.cook.table.got"),
    },
    prep: {
      label: t("ui.cook.prep.label"),
      title: t("ui.cook.prep.title"),
      hint: t("ui.cook.prep.hint"),
      done: t("ui.cook.prep.done"),
      taskDone: t("ui.cook.prep.task_done"),
    },
    step: {
      label: t("ui.cook.step.label"),
      short: t("ui.cook.step.short"),
      upNext: t("ui.cook.step.up_next"),
      back: t("ui.cook.step.back"),
      next: t("ui.cook.step.next"),
      finish: t("ui.cook.step.finish"),
    },
    timer: {
      title: t("ui.cook.timer.title"),
      start: t("ui.cook.timer.start"),
      pause: t("ui.cook.timer.pause"),
      resume: t("ui.cook.timer.resume"),
      reset: t("ui.cook.timer.reset"),
      done: t("ui.cook.timer.done"),
      running: t("ui.cook.timer.running"),
    },
    chat: {
      open: t("ui.cook.chat.open"),
      title: t("ui.cook.chat.title"),
      where: t("ui.cook.chat.where"),
      whereTable: t("ui.cook.chat.where_table"),
      wherePrep: t("ui.cook.chat.where_prep"),
      close: t("ui.cook.chat.close"),
      placeholder: t("ui.cook.chat.placeholder"),
      send: t("ui.cook.chat.send"),
      photo: t("ui.cook.chat.photo"),
      photoAttached: t("ui.cook.chat.photo_attached"),
      removePhoto: t("ui.cook.chat.remove_photo"),
      photoLabel: t("ui.cook.chat.photo_label"),
      thinking: t("ui.cook.chat.thinking"),
      empty: t("ui.cook.chat.empty"),
      no_key: t("ui.cook.chat.no_key"),
      budget_exceeded: t("ui.cook.chat.budget_exceeded"),
      failed: t("ui.cook.chat.failed"),
    },
    done: {
      title: t("ui.cook.done.title"),
      rate: t("ui.cook.done.rate"),
      stars: {
        one: t("ui.recipes.detail.stars.one"),
        few: t("ui.recipes.detail.stars.few"),
        other: t("ui.recipes.detail.stars.other"),
      },
      deductTitle: t("ui.cook.done.deduct_title"),
      deductHint: t("ui.cook.done.deduct_hint"),
      left: t("ui.cook.done.left"),
      usedUp: t("ui.cook.done.used_up"),
      notUsed: t("ui.cook.done.not_used"),
      less: t("ui.cook.done.less"),
      more: t("ui.cook.done.more"),
      confirm: t("ui.cook.done.confirm"),
      skip: t("ui.cook.done.skip"),
      nothing: t("ui.cook.done.nothing"),
      failed: t("ui.cook.done.failed"),
    },
    units: unitStrings(t),
  };
}
export type CookStrings = ReturnType<typeof cookStrings>;
