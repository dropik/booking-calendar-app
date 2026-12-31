import React from "react";

import M3DatePicker from "../m3/M3DatePicker";

type ToDateInputProps = {
  from: string,
  to: string,
  setTo: (value: string) => void,
  setIsToComplete: (value: boolean) => void
};

export default function ToDateInput({ from, to, setTo, setIsToComplete }: ToDateInputProps): React.JSX.Element {
  return (
    <M3DatePicker
      id="to"
      label="Al"
      value={to}
      onChange={setTo}
      onCompleteChange={setIsToComplete}
      errorText="Periodo non valido"
      shouldDisableDate={(date) => date < from}
    />
  );
}
