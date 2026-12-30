import type { MouseEvent, ReactNode } from "react";

import { cloneElement, useState } from "react";

import ResourceOptionPicker from "./ResourceOptionPicker";

import { Popover } from "@/components/bakaui";

type Props = {
  resourceId: number;
  propertyId?: number;
  title: ReactNode;
  /** The pressable element that opens the picker. */
  trigger: any;
  onChanged?: (dbValue?: string) => void;
};

/** The picker anchored to the button that opens it. */
const OptionPickerPopover = ({ resourceId, propertyId, title, trigger, onChanged }: Props) => {
  const [open, setOpen] = useState(false);
  // A resource list renders hundreds of these; only one that was asked for gets an overlay.
  const [mounted, setMounted] = useState(false);

  if (!mounted) {
    return cloneElement(trigger, {
      onClick: (e: MouseEvent) => {
        e.stopPropagation();
        setMounted(true);
        setOpen(true);
      },
    });
  }

  return (
    <Popover placement="bottom" trigger={trigger} visible={open} onVisibleChange={setOpen}>
      {/* Events of a portal still bubble to the card that rendered it. */}
      <div
        className="w-80 max-w-[90vw] p-1"
        data-option-picker=""
        role="presentation"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-2 text-sm font-semibold">{title}</div>
        {open && (
          <ResourceOptionPicker
            propertyId={propertyId}
            resourceIds={[resourceId]}
            onChanged={onChanged}
          />
        )}
      </div>
    </Popover>
  );
};

export default OptionPickerPopover;
