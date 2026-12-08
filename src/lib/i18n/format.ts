export type TranslateParams = Record<string, string | number>;

/** Replaces `{name}` placeholders. Unknown placeholders are kept as they are. */
export function interpolate(
  template: string,
  params?: TranslateParams,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}
