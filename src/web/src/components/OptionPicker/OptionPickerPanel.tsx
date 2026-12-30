import type { OptionItem } from "./model";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  addOption,
  findOption,
  optionText,
  parseOptionText,
  readOptions,
  updateOption,
} from "./model";
import { useResourceOptionValues } from "./useResourceOptionValues";

import { ColorPicker, Input, Spinner } from "@/components/bakaui";
import { Button } from "@/components/bakaui-next";
import { buildColorValueString } from "@/components/bakaui/components/ColorPicker";
import colors from "@/components/bakaui/colors";
import { autoBackgroundColor, uuidv4 } from "@/components/utils";
import { PropertyType } from "@/sdk/constants";

type Props = {
  resourceIds: number[];
  propertyId: number;
  onChanged?: (dbValue?: string) => void;
};

type Row = ReturnType<typeof useResourceOptionValues>;

const chipStyle = (color?: string) =>
  color ? { color, backgroundColor: autoBackgroundColor(color) } : undefined;

/** Picks, creates and manages the options of one property, for one or many resources. */
const OptionPickerPanel = ({ resourceIds, propertyId, onChanged }: Props) => {
  const { t } = useTranslation();
  const values = useResourceOptionValues(resourceIds, propertyId, onChanged);
  const { property, selections, failed, toggle, editOptions } = values;
  const [keyword, setKeyword] = useState("");
  const [managing, setManaging] = useState(false);

  const items = useMemo(
    () => (property ? readOptions(property.type, property.options as any) : []),
    [property],
  );
  const counts = useMemo(() => {
    const result: Record<string, number> = {};

    for (const selected of Object.values(selections)) {
      for (const id of selected) result[id] = (result[id] ?? 0) + 1;
    }

    return result;
  }, [selections]);

  if (failed) {
    return (
      <p className="p-3 text-sm text-danger" role="alert">
        {t("resource.optionPicker.loadFailed")}
      </p>
    );
  }
  if (!property) {
    return (
      <div className="flex justify-center p-6">
        <Spinner size="sm" />
      </div>
    );
  }

  const isTags = property.type === PropertyType.Tags;
  const isSingle = property.type === PropertyType.SingleChoice;
  const ignoreCase = (property.options as any)?.ignoreCase;
  const total = resourceIds.length;
  const query = keyword.trim();
  const target = parseOptionText(property.type, query);
  const canCreate = !managing && !!target.name && !findOption(items, target, ignoreCase);
  const shown = items.filter(
    (i) =>
      (managing || !i.hidden || counts[i.id]) &&
      (managing || optionText(i).toLowerCase().includes(query.replace("：", ":").toLowerCase())),
  );
  const groups = [...new Set(shown.map((i) => i.group ?? ""))];

  const create = () => {
    if (!target.name) return;
    const existing = findOption(items, target, ignoreCase);
    const id = existing?.id ?? uuidv4();

    if (!existing) {
      void editOptions((type, options) => addOption(type, options, { id, ...target }));
    }
    void toggle(id, true);
    setKeyword("");
  };

  return (
    <div className="flex w-full flex-col gap-2" data-option-picker="">
      {managing ? (
        <p className="text-xs text-default-500">{t("resource.optionPicker.manageHint")}</p>
      ) : (
        <>
          <Input
            aria-label={t<string>("resource.optionPicker.search")}
            placeholder={t<string>(
              isTags ? "resource.optionPicker.searchTag" : "resource.optionPicker.search",
            )}
            size="sm"
            value={keyword}
            onKeyDown={(e) => {
              // Keep typing away from the card's and the page's shortcuts.
              if (e.key !== "Escape") e.stopPropagation();
              if (e.key === "Enter" && !e.nativeEvent.isComposing) create();
            }}
            onValueChange={setKeyword}
          />
          {canCreate && (
            <Button intent="secondary" size="sm" onPress={create}>
              {t("resource.optionPicker.create", { name: query })}
            </Button>
          )}
        </>
      )}
      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {shown.length === 0 && (
          <p className="py-2 text-center text-xs text-default-400">
            {t("resource.optionPicker.empty")}
          </p>
        )}
        {groups.map((group) => (
          <div key={group} className="flex flex-col gap-1">
            {isTags && (
              <div className="text-xs font-medium text-default-500">
                {group || t("resource.optionPicker.ungrouped")}
              </div>
            )}
            <div className={managing ? "flex flex-col gap-1" : "flex flex-wrap gap-1"}>
              {shown
                .filter((i) => (i.group ?? "") === group)
                .map((item) => {
                  if (managing) {
                    return <ManageRow key={item.id} item={item} items={items} values={values} />;
                  }
                  const count = counts[item.id] ?? 0;
                  const all = count > 0 && count >= total;
                  const some = count > 0 && !all;

                  return (
                    <button
                      key={item.id}
                      aria-pressed={all ? true : some ? "mixed" : false}
                      className={`min-h-8 rounded-full border-2 px-3 text-sm ${
                        all
                          ? "border-current font-bold"
                          : some
                            ? "border-dashed border-current"
                            : "border-transparent"
                      } ${item.color ? "" : "bg-default-100 text-default-700"}`}
                      style={chipStyle(item.color)}
                      type="button"
                      onClick={() => void toggle(item.id, !all)}
                    >
                      {all && <span aria-hidden>✓ </span>}
                      {item.name}
                      {some && ` ${count}/${total}`}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-default-200 pt-2">
        <span className="min-w-0 flex-1 text-xs text-default-400">
          {!managing &&
            t(
              total > 1
                ? "resource.optionPicker.partialHint"
                : isSingle
                  ? "resource.optionPicker.singleHint"
                  : "resource.optionPicker.savedHint",
            )}
        </span>
        <Button
          intent="secondary"
          size="sm"
          onPress={() => {
            setManaging(!managing);
            setKeyword("");
          }}
        >
          {t(managing ? "resource.optionPicker.done" : "resource.optionPicker.manage")}
        </Button>
      </div>
    </div>
  );
};

const ManageRow = ({
  item,
  items,
  values,
}: {
  item: OptionItem;
  items: OptionItem[];
  values: Row;
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(optionText(item));
  const [confirming, setConfirming] = useState<{ usage?: number }>();
  const property = values.property!;
  const colorTimer = useRef<ReturnType<typeof setTimeout>>();
  const pendingColor = useRef<() => void>();
  const flushColor = () => {
    clearTimeout(colorTimer.current);
    pendingColor.current?.();
    pendingColor.current = undefined;
  };

  useEffect(() => flushColor, []);

  const rename = () => {
    const next = parseOptionText(property.type, draft);
    const clash = findOption(items, next, (property.options as any)?.ignoreCase);

    if (!next.name || (clash && clash.id !== item.id)) {
      setDraft(optionText(item));

      return;
    }
    if (optionText(next) === optionText(item)) return;
    void values.editOptions((type, options) =>
      updateOption(type, options, item.id, { group: undefined, ...next }),
    );
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <ColorPicker
          color={item.color ?? colors.color}
          trigger={
            <button
              aria-label={t<string>("resource.optionPicker.color", { name: item.name })}
              className="h-6 w-6 shrink-0 rounded-full border border-default-300"
              style={{ backgroundColor: item.color ?? colors.color }}
              type="button"
            />
          }
          onChange={(next) => {
            const color = buildColorValueString(next);

            // The picker reports every movement of the pointer; save where it comes to rest.
            clearTimeout(colorTimer.current);
            pendingColor.current = () =>
              void values.editOptions((type, options) =>
                updateOption(type, options, item.id, { color }),
              );
            colorTimer.current = setTimeout(flushColor, 400);
          }}
        />
        <Input
          aria-label={t<string>("resource.optionPicker.name", { name: item.name })}
          size="sm"
          value={draft}
          onBlur={rename}
          onKeyDown={(e) => {
            if (e.key !== "Escape") e.stopPropagation();
            if (e.key === "Enter" && !e.nativeEvent.isComposing) rename();
          }}
          onValueChange={setDraft}
        />
        <Button
          intent="ghost"
          size="sm"
          onPress={async () => setConfirming({ usage: await values.usage(item.id) })}
        >
          <span className="text-danger">{t("resource.optionPicker.delete")}</span>
        </Button>
      </div>
      {confirming && (
        <div className="flex items-center gap-2 rounded-md bg-danger-50 p-2 text-xs text-danger-700">
          <span className="min-w-0 flex-1">
            {confirming.usage === undefined
              ? t("resource.optionPicker.deleteWarning")
              : t("resource.optionPicker.deleteUsage", { count: confirming.usage })}
          </span>
          <Button intent="secondary" size="sm" onPress={() => setConfirming(undefined)}>
            {t("resource.optionPicker.cancel")}
          </Button>
          <Button intent="danger" size="sm" onPress={() => void values.remove(item)}>
            {t("resource.optionPicker.confirmDelete")}
          </Button>
        </div>
      )}
    </div>
  );
};

export default OptionPickerPanel;
