import type { IProperty } from "@/components/Property/models";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import OptionPickerPanel from "./OptionPickerPanel";

import { Spinner, toast } from "@/components/bakaui";
import { Button } from "@/components/bakaui-next";
import { useResourceApi } from "@/features/management/resourceContext";
import { PropertyType } from "@/sdk/constants";

type Props = {
  resourceIds: number[];
  /** A single property. Without it, every tags property is offered. */
  propertyId?: number;
  onChanged?: (dbValue?: string) => void;
};

/** The options of a given property, or of whichever tags property the reader chooses. */
const ResourceOptionPicker = ({ resourceIds, propertyId, onChanged }: Props) => {
  const { t } = useTranslation();
  const api = useResourceApi();
  const [properties, setProperties] = useState<IProperty[]>();
  const [chosen, setChosen] = useState<number>();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (propertyId !== undefined) return;
    let cancelled = false;

    void api.customProperty.getAllCustomProperties().then((rsp) => {
      if (cancelled || rsp.code) return;
      setProperties(
        ((rsp.data ?? []) as unknown as IProperty[]).filter((p) => p.type === PropertyType.Tags),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [propertyId]);

  if (propertyId !== undefined) {
    return (
      <OptionPickerPanel
        key={propertyId}
        propertyId={propertyId}
        resourceIds={resourceIds}
        onChanged={onChanged}
      />
    );
  }

  if (!properties) {
    return (
      <div className="flex justify-center p-6">
        <Spinner size="sm" />
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 p-2" data-option-picker="">
        <p className="text-sm text-default-500">{t("resource.optionPicker.noTagsProperty")}</p>
        <Button
          intent="primary"
          isDisabled={creating}
          size="sm"
          onPress={async () => {
            setCreating(true);
            const rsp = await api.customProperty.addCustomProperty({
              name: t<string>("resource.optionPicker.tagsPropertyName"),
              type: PropertyType.Tags,
              options: JSON.stringify({ tags: [] }),
            });

            setCreating(false);
            if (rsp.code || !rsp.data) {
              toast.danger(t("resource.optionPicker.saveFailed"));

              return;
            }
            setProperties([rsp.data as unknown as IProperty]);
          }}
        >
          {t("resource.optionPicker.createTagsProperty")}
        </Button>
      </div>
    );
  }

  const current = properties.find((p) => p.id === chosen) ?? properties[0]!;

  return (
    <div className="flex w-full flex-col gap-2" data-option-picker="">
      {properties.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {properties.map((p) => (
            <Button
              key={p.id}
              aria-pressed={p.id === current.id}
              intent={p.id === current.id ? "primary" : "ghost"}
              size="sm"
              onPress={() => setChosen(p.id)}
            >
              {p.name}
            </Button>
          ))}
        </div>
      )}
      <OptionPickerPanel
        key={current.id}
        propertyId={current.id}
        resourceIds={resourceIds}
        onChanged={onChanged}
      />
    </div>
  );
};

export default ResourceOptionPicker;
