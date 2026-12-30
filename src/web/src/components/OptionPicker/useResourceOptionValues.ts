import type { RawOptions, OptionItem } from "./model";
import type { IProperty } from "@/components/Property/models";
import type { Resource } from "@/core/models/Resource";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { readOptions, removeOption, toggleSelection } from "./model";

import { toast } from "@/components/bakaui";
import { useValueScopePriority } from "@/components/Property/ScopePriority/useScopePriority";
import { serializeStandardValue } from "@/components/StandardValue/helpers";
import { createScopePreferenceLookup, resolveScopedValue } from "@/core/models/Resource";
import { useResourceApi, useResourceOwner } from "@/features/management/resourceContext";
import { PropertyPool, PropertyType, ResourceAdditionalItem } from "@/sdk/constants";
import {
  applyLocalResourceChangeSignal,
  useResourceEntitiesStore,
} from "@/stores/resourceEntities";

const BATCH_SIZE = 100;

const chunk = <T>(items: T[]) =>
  Array.from({ length: Math.ceil(items.length / BATCH_SIZE) }, (_, i) =>
    items.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE),
  );

/**
 * One custom choice/tags property and its value on some resources. Every change is saved at
 * once; writes run one after another so that quick clicks land in the order they were made.
 */
export function useResourceOptionValues(
  resourceIds: number[],
  propertyId: number,
  /** After every save; carries the new value when a single resource's value was written. */
  onChanged?: (dbValue?: string) => void,
) {
  const { t } = useTranslation();
  const api = useResourceApi();
  const owner = useResourceOwner();
  const { forProperty: priorityFor } = useValueScopePriority();

  const [property, setProperty] = useState<IProperty>();
  const [selections, setSelections] = useState<Record<number, string[]>>({});
  const [failed, setFailed] = useState(false);

  const propertyRef = useRef<IProperty>();
  const selectionsRef = useRef<Record<number, string[]>>({});
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const optionsChanged = useRef(false);

  const showProperty = (next: IProperty) => {
    propertyRef.current = next;
    setProperty(next);
  };
  const showSelections = (next: Record<number, string[]>) => {
    selectionsRef.current = next;
    setSelections(next);
  };

  const fetchProperty = async () => {
    const rsp = await api.customProperty.getCustomPropertyByKeys({ ids: [propertyId] });
    const found = rsp.data?.[0] as unknown as IProperty | undefined;

    if (rsp.code || !found) throw new Error(rsp.message ?? "property not found");

    return found;
  };

  const loadSelections = async () => {
    const next: Record<number, string[]> = {};

    for (const ids of chunk(resourceIds)) {
      const rsp = await api.resource.getResourcesByKeys({
        ids,
        additionalItems: ResourceAdditionalItem.All,
      });

      if (rsp.code) throw new Error(rsp.message ?? String(rsp.code));
      for (const resource of (rsp.data ?? []) as unknown as Resource[]) {
        const p = resource.properties?.[PropertyPool.Custom]?.[propertyId];
        const value = resolveScopedValue(
          p?.values,
          priorityFor(PropertyPool.Custom, propertyId),
          createScopePreferenceLookup(resource.scopePreferences)(PropertyPool.Custom, propertyId),
          p?.profileScopePriority,
        )?.value as string | string[] | undefined;

        next[resource.id] = value == undefined ? [] : Array.isArray(value) ? value : [value];
      }
    }

    return next;
  };

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchProperty(), loadSelections()])
      .then(([p, s]) => {
        if (cancelled) return;
        showProperty(p);
        showSelections(s);
      })
      .catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
    };
  }, [propertyId, resourceIds.join(",")]);

  // Renaming, recoloring and deleting also change what other loaded resources show.
  useEffect(
    () => () => {
      if (!optionsChanged.current || (owner && !owner.isLocal)) return;
      void queue.current.then(() =>
        applyLocalResourceChangeSignal({
          metadataIds: Object.keys(useResourceEntitiesStore.getState().entities).map(Number),
          mediaCacheIds: [],
        }),
      );
    },
    [],
  );

  const enqueue = (job: () => Promise<void>) => {
    const run = queue.current.then(job).catch(async () => {
      toast.danger(t("resource.optionPicker.saveFailed"));
      // Show what was really saved.
      try {
        showProperty(await fetchProperty());
        showSelections(await loadSelections());
      } catch {
        setFailed(true);
      }
    });

    queue.current = run;

    return run;
  };

  const refresh = async (ids: number[], value?: string) => {
    if (!owner || owner.isLocal) {
      await applyLocalResourceChangeSignal({ metadataIds: ids, mediaCacheIds: [] });
    }
    onChanged?.(value);
  };

  /** Adds the option to, or removes it from, every one of the resources. */
  const toggle = useCallback(
    (optionId: string, add: boolean) =>
      enqueue(async () => {
        const current = propertyRef.current!;
        const known = new Set(
          readOptions(current.type, current.options as RawOptions).map((o) => o.id),
        );

        // An option that failed to be created, or was deleted, must not replace a value.
        if (add && !known.has(optionId)) return;
        const next = { ...selectionsRef.current };
        const writes = new Map<string | undefined, number[]>();

        for (const id of resourceIds) {
          const before = next[id] ?? [];
          const after = toggleSelection(current.type, before, optionId, add).filter((v) =>
            known.has(v),
          );

          if (after.length === before.length && after.every((v, i) => v === before[i])) continue;
          next[id] = after;

          const dbValue =
            after.length === 0
              ? undefined
              : serializeStandardValue(
                  current.type === PropertyType.SingleChoice ? after[0] : after,
                  current.dbValueType!,
                );

          writes.set(dbValue, [...(writes.get(dbValue) ?? []), id]);
        }
        showSelections(next);

        for (const [value, ids] of writes) {
          // No value clears it; the generated type does not say it may be absent.
          const base = {
            propertyId,
            isCustomProperty: true,
            isBizValue: false,
            value: value as string,
          };
          const rsp =
            ids.length === 1
              ? await api.resource.putResourcePropertyValue(ids[0]!, base)
              : await api.resource.bulkPutResourcePropertyValue({ ...base, resourceIds: ids });

          if (rsp.code) throw new Error(rsp.message ?? String(rsp.code));
        }
        if (writes.size) {
          await refresh(
            [...writes.values()].flat(),
            resourceIds.length === 1 ? [...writes.keys()][0] : undefined,
          );
        }
      }),
    [api, propertyId, resourceIds.join(","), onChanged],
  );

  /** Saves a change to the property's options, applied to their latest saved state. */
  const editOptions = (change: (type: PropertyType, options: RawOptions) => RawOptions) =>
    enqueue(async () => {
      const latest = await fetchProperty();
      const options = change(latest.type, (latest.options ?? {}) as RawOptions);
      const rsp = await api.customProperty.putCustomProperty(propertyId, {
        name: latest.name,
        type: latest.type,
        options: JSON.stringify(options),
      });

      if (rsp.code) throw new Error(rsp.message ?? String(rsp.code));
      optionsChanged.current = true;
      showProperty({ ...latest, options });
      onChanged?.();
    });

  const remove = async (item: OptionItem) => {
    await editOptions((type, options) => removeOption(type, options, item.id));
    showSelections(
      Object.fromEntries(
        Object.entries(selectionsRef.current).map(([id, v]) => [
          id,
          v.filter((x) => x !== item.id),
        ]),
      ),
    );
  };

  /** Number of values using the option, or undefined when this device cannot tell. */
  const usage = async (optionId: string) => {
    if (owner && !owner.isLocal) return undefined;
    const rsp = await api.customProperty.getCustomPropertyValueUsage(propertyId, {
      value: optionId,
    });

    return rsp.code ? undefined : rsp.data;
  };

  return { property, selections, failed, toggle, editOptions, remove, usage };
}
