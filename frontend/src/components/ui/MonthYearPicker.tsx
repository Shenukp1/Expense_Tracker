// The purpose of this file is to pair month and year Select controls for choosing budget periods.

import { useId, useMemo } from "react";
import type { ReactElement } from "react";
import { MONTH_NAMES } from "../../types/monthlyBudgets";
import { Select } from "./Select";
import type { SelectOption } from "./Select";

interface MonthYearPickerBaseProps {
  label: string;
  year: number;
  years: readonly number[];
  onYearChange: (year: number) => void;
  disabled?: boolean;
}

export interface MonthYearPickerOptionalProps
  extends MonthYearPickerBaseProps {
  allowEmpty: true;
  month: number | "";
  onMonthChange: (month: number | "") => void;
}

export interface MonthYearPickerRequiredProps
  extends MonthYearPickerBaseProps {
  allowEmpty?: false;
  month: number;
  onMonthChange: (month: number) => void;
}

export type MonthYearPickerProps =
  | MonthYearPickerOptionalProps
  | MonthYearPickerRequiredProps;

export function MonthYearPicker(props: MonthYearPickerProps): ReactElement {
  const { label, year, years, onYearChange, disabled = false } = props;
  const monthSelectId: string = useId();

  const monthOptions: readonly SelectOption[] = useMemo((): SelectOption[] => {
    const baseOptions: SelectOption[] = MONTH_NAMES.map(
      (name: string, index: number): SelectOption => ({
        value: String(index),
        label: name.slice(0, 3),
      }),
    );

    if (props.allowEmpty) {
      return [{ value: "", label: "Month..." }, ...baseOptions];
    }

    return baseOptions;
  }, [props.allowEmpty]);

  const yearOptions: readonly SelectOption[] = useMemo(
    (): SelectOption[] =>
      years.map(
        (candidateYear: number): SelectOption => ({
          value: String(candidateYear),
          label: String(candidateYear),
        }),
      ),
    [years],
  );

  const handleMonthChange = (nextValue: string): void => {
    if (props.allowEmpty) {
      props.onMonthChange(nextValue === "" ? "" : Number(nextValue));
      return;
    }

    if (nextValue !== "") {
      props.onMonthChange(Number(nextValue));
    }
  };

  const handleYearChange = (nextValue: string): void => {
    onYearChange(Number(nextValue));
  };

  const monthValue: string = props.month === "" ? "" : String(props.month);

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={monthSelectId}
        className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-text-muted"
      >
        {label}
      </label>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <Select
            id={monthSelectId}
            ariaLabel={label}
            sheetTitle={label}
            value={monthValue}
            options={monthOptions}
            onChange={handleMonthChange}
            placeholder="Month..."
            disabled={disabled}
          />
        </div>
        <Select
          ariaLabel={`${label} year`}
          sheetTitle={`${label} year`}
          value={String(year)}
          options={yearOptions}
          onChange={handleYearChange}
          disabled={disabled}
          mono
          className="w-28 sm:w-24 shrink-0"
        />
      </div>
    </div>
  );
}
