"use client";

import { FilterSelect } from "@/components/data-table/filter-select";
import { typeLabel, useTaskTypes } from "@/features/activities";
import { ANSWER_TYPES, YES_NO_ANSWERS, YES_NO_LABELS } from "../constants";
import type { HistoryAnswerParams } from "../utils";

/**
 * The Type filter of every history view, by the type each answer was given for. Yes-No adds an
 * Answer filter; choosing a type always starts it at All.
 */
export function HistoryAnswerFilters({
  type,
  answer,
  onChange,
}: HistoryAnswerParams & { onChange: (changes: Partial<HistoryAnswerParams>) => void }) {
  const types = useTaskTypes().data?.items;
  return (
    <>
      <FilterSelect
        label="Type"
        value={type}
        options={ANSWER_TYPES.map((t) => ({ value: t, label: typeLabel(t, types) }))}
        onChange={(next) => onChange({ type: next as HistoryAnswerParams["type"], answer: null })}
      />
      {type === "YES_NO" ? (
        <FilterSelect
          label="Answer"
          value={answer}
          options={YES_NO_ANSWERS.map((a) => ({ value: a, label: YES_NO_LABELS[a] }))}
          onChange={(next) => onChange({ answer: next as HistoryAnswerParams["answer"] })}
        />
      ) : null}
    </>
  );
}
