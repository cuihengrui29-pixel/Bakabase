import { describe, expect, it } from "vitest";

import {
  addOption,
  findOption,
  parseOptionText,
  readOptions,
  removeOption,
  toggleSelection,
  updateOption,
} from "../model";

import { PropertyType } from "@/sdk/constants";

const { SingleChoice, MultipleChoice, Tags } = PropertyType;

describe("option picker model", () => {
  it("reads a group from the text of a tag only", () => {
    expect(parseOptionText(Tags, " 题材：风景 ")).toEqual({ group: "题材", name: "风景" });
    expect(parseOptionText(Tags, "风景")).toEqual({ name: "风景" });
    expect(parseOptionText(MultipleChoice, "a:b")).toEqual({ name: "a:b" });
  });

  it("keeps unknown members while adding, renaming and regrouping", () => {
    const added = addOption(
      Tags,
      { ignoreCase: true, tags: [] },
      { id: "1", name: "a", group: "g" },
    );
    const renamed = updateOption(Tags, added, "1", { name: "b", group: undefined });

    expect(renamed.ignoreCase).toBe(true);
    expect(readOptions(Tags, renamed)).toEqual([expect.objectContaining({ id: "1", name: "b" })]);
    expect(readOptions(Tags, renamed)[0]!.group).toBeUndefined();
  });

  it("matches an existing option by group and name, folding case only when told to", () => {
    const items = readOptions(MultipleChoice, { choices: [{ value: "1", label: "Drama" }] });

    expect(findOption(items, { name: "drama" })).toBeUndefined();
    expect(findOption(items, { name: "drama" }, true)?.id).toBe("1");
  });

  it("removes a deleted option from the default value too", () => {
    const choices = [
      { value: "1", label: "a" },
      { value: "2", label: "b" },
    ];

    expect(
      removeOption(MultipleChoice, { choices, defaultValue: ["1", "2"] }, "1").defaultValue,
    ).toEqual(["2"]);
    expect(
      removeOption(SingleChoice, { choices, defaultValue: "1" }, "1").defaultValue,
    ).toBeUndefined();
  });

  it("replaces a single choice and appends to the others", () => {
    expect(toggleSelection(SingleChoice, ["1"], "2", true)).toEqual(["2"]);
    expect(toggleSelection(MultipleChoice, ["1"], "2", true)).toEqual(["1", "2"]);
    expect(toggleSelection(Tags, ["1", "2"], "1", false)).toEqual(["2"]);
  });
});
