import type * as I18next from "react-i18next";

import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OptionPickerPanel from "../OptionPickerPanel";

import { PropertyPool, PropertyType, PropertyValueScope, StandardValueType } from "@/sdk/constants";

const api = vi.hoisted(() => ({
  customProperty: {
    getCustomPropertyByKeys: vi.fn(),
    putCustomProperty: vi.fn(),
    getCustomPropertyValueUsage: vi.fn(),
  },
  resource: {
    getResourcesByKeys: vi.fn(),
    putResourcePropertyValue: vi.fn(),
    bulkPutResourcePropertyValue: vi.fn(),
  },
}));

vi.mock("@/features/management/resourceContext", () => ({
  useResourceApi: () => api,
  useResourceOwner: () => undefined,
}));
vi.mock("@/components/Property/ScopePriority/useScopePriority", () => ({
  useValueScopePriority: () => ({ forProperty: () => [PropertyValueScope.Manual] }),
}));
vi.mock("react-i18next", async (original) => ({
  ...(await original<typeof I18next>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

const resource = (id: number, value?: string[]) => ({
  id,
  properties: {
    [PropertyPool.Custom]: {
      7: { values: value ? [{ scope: PropertyValueScope.Manual, value, bizValue: value }] : [] },
    },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  api.customProperty.getCustomPropertyByKeys.mockResolvedValue({
    code: 0,
    data: [
      {
        id: 7,
        name: "Genre",
        type: PropertyType.MultipleChoice,
        dbValueType: StandardValueType.ListString,
        options: {
          choices: [
            { value: "a", label: "Travel" },
            { value: "b", label: "Food" },
          ],
        },
      },
    ],
  });
  api.customProperty.putCustomProperty.mockResolvedValue({ code: 0 });
  api.resource.putResourcePropertyValue.mockResolvedValue({ code: 0 });
  api.resource.bulkPutResourcePropertyValue.mockResolvedValue({ code: 0 });
});
afterEach(cleanup);

describe("OptionPickerPanel", () => {
  it("saves a picked option at once, keeping the ones already chosen", async () => {
    api.resource.getResourcesByKeys.mockResolvedValue({ code: 0, data: [resource(1, ["a"])] });
    render(<OptionPickerPanel propertyId={7} resourceIds={[1]} />);

    fireEvent.click(await screen.findByRole("button", { name: "Food" }));

    await waitFor(() =>
      expect(api.resource.putResourcePropertyValue).toHaveBeenCalledWith(1, {
        propertyId: 7,
        isCustomProperty: true,
        isBizValue: false,
        value: "a,b",
      }),
    );
  });

  it("completes a partly shared option without losing each resource's other values", async () => {
    api.resource.getResourcesByKeys.mockResolvedValue({
      code: 0,
      data: [resource(1, ["a"]), resource(2, ["b"]), resource(3)],
    });
    render(<OptionPickerPanel propertyId={7} resourceIds={[1, 2, 3]} />);

    const travel = await screen.findByRole("button", { name: /Travel/ });

    expect(travel).toHaveAttribute("aria-pressed", "mixed");
    fireEvent.click(travel);

    await waitFor(() => expect(api.resource.putResourcePropertyValue).toHaveBeenCalledTimes(2));
    expect(api.resource.putResourcePropertyValue).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ value: "b,a" }),
    );
    expect(api.resource.putResourcePropertyValue).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ value: "a" }),
    );
  });

  it("does not assign an option that could not be created", async () => {
    api.resource.getResourcesByKeys.mockResolvedValue({ code: 0, data: [resource(1, ["a"])] });
    api.customProperty.putCustomProperty.mockResolvedValue({ code: 500 });
    render(<OptionPickerPanel propertyId={7} resourceIds={[1]} />);

    const input = await screen.findByRole("textbox");

    fireEvent.change(input, { target: { value: "Music" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(api.resource.getResourcesByKeys).toHaveBeenCalledTimes(2));
    expect(api.resource.putResourcePropertyValue).not.toHaveBeenCalled();
  });
});
