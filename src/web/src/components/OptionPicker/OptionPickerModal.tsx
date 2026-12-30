import type { DestroyableProps } from "@/components/bakaui/types";

import { useState } from "react";
import { useTranslation } from "react-i18next";

import ResourceOptionPicker from "./ResourceOptionPicker";

import { Modal } from "@/components/bakaui";

type Props = {
  resourceIds: number[];
  onChanged?: () => void;
} & DestroyableProps;

/** Tags many resources at once. */
const OptionPickerModal = ({ resourceIds, onChanged, onDestroyed }: Props) => {
  const { t } = useTranslation();
  // The selection may change underneath; this dialog stays with what it was opened for.
  const [ids] = useState(() => [...resourceIds]);

  return (
    <Modal
      defaultVisible
      footer={false}
      size="lg"
      title={t<string>("resource.optionPicker.batchTitle", { count: ids.length })}
      onDestroyed={onDestroyed}
    >
      <div className="pb-4">
        <ResourceOptionPicker resourceIds={ids} onChanged={onChanged} />
      </div>
    </Modal>
  );
};

export default OptionPickerModal;
