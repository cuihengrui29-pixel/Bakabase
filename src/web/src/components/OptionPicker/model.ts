import { PropertyType } from "@/sdk/constants";

/** A choice or a tag, in the shape the picker works with. */
export type OptionItem = {
  id: string;
  name: string;
  group?: string;
  color?: string;
  hidden?: boolean;
};

/** Raw options of a SingleChoice, MultipleChoice or Tags property. Unknown members are kept. */
export type RawOptions = Record<string, any> & { ignoreCase?: boolean };

export const isPickableType = (type: PropertyType) =>
  type === PropertyType.SingleChoice ||
  type === PropertyType.MultipleChoice ||
  type === PropertyType.Tags;

const listKey = (type: PropertyType) => (type === PropertyType.Tags ? "tags" : "choices");
const nameKey = (type: PropertyType) => (type === PropertyType.Tags ? "name" : "label");

export function readOptions(type: PropertyType, options: RawOptions | undefined): OptionItem[] {
  return ((options?.[listKey(type)] ?? []) as any[]).map((o) => ({
    id: o.value,
    name: o[nameKey(type)] ?? "",
    group: type === PropertyType.Tags ? o.group || undefined : undefined,
    color: o.color,
    hidden: o.hide,
  }));
}

export const optionText = (item: Pick<OptionItem, "name" | "group">) =>
  item.group ? `${item.group}:${item.name}` : item.name;

/** "group:name" (either colon) names a grouped tag; choices have no groups. */
export function parseOptionText(type: PropertyType, text: string) {
  const trimmed = text.trim();

  if (type !== PropertyType.Tags) return { name: trimmed };
  const match = /^(.*?)[:：](.*)$/.exec(trimmed);

  if (!match) return { name: trimmed };

  return { group: match[1]!.trim() || undefined, name: match[2]!.trim() };
}

export function findOption(
  items: OptionItem[],
  target: { name: string; group?: string },
  ignoreCase?: boolean,
) {
  const fold = (s?: string) => (ignoreCase ? (s ?? "").toLowerCase() : (s ?? ""));

  return items.find(
    (i) => fold(i.name) === fold(target.name) && fold(i.group) === fold(target.group),
  );
}

export function addOption(
  type: PropertyType,
  options: RawOptions | undefined,
  item: OptionItem,
): RawOptions {
  const raw: Record<string, any> = { value: item.id, [nameKey(type)]: item.name };

  if (item.group) raw.group = item.group;

  return { ...options, [listKey(type)]: [...(options?.[listKey(type)] ?? []), raw] };
}

export function updateOption(
  type: PropertyType,
  options: RawOptions | undefined,
  id: string,
  patch: { name?: string; group?: string; color?: string },
): RawOptions {
  return {
    ...options,
    [listKey(type)]: ((options?.[listKey(type)] ?? []) as any[]).map((o) => {
      if (o.value !== id) return o;
      const next = { ...o };

      if (patch.name !== undefined) next[nameKey(type)] = patch.name;
      if ("group" in patch) next.group = patch.group;
      if (patch.color !== undefined) next.color = patch.color;

      return next;
    }),
  };
}

export function removeOption(
  type: PropertyType,
  options: RawOptions | undefined,
  id: string,
): RawOptions {
  const next: RawOptions = {
    ...options,
    [listKey(type)]: ((options?.[listKey(type)] ?? []) as any[]).filter((o) => o.value !== id),
  };

  if (Array.isArray(next.defaultValue)) {
    next.defaultValue = next.defaultValue.filter((v: string) => v !== id);
  } else if (next.defaultValue === id) {
    delete next.defaultValue;
  }

  return next;
}

/** The selection of one resource after adding or removing one option. */
export function toggleSelection(
  type: PropertyType,
  selected: string[],
  id: string,
  add: boolean,
): string[] {
  if (!add) return selected.filter((v) => v !== id);
  if (type === PropertyType.SingleChoice) return [id];

  return selected.includes(id) ? selected : [...selected, id];
}
