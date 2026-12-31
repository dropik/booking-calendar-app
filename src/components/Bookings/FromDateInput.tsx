import React from "react";

import M3DatePicker from "../m3/M3DatePicker";

type FromDateInputProps = {
  from: string,
  to: string,
  setFrom: (value: string) => void,
  setIsFromComplete: (value: boolean) => void
};

export default function FromDateInput({ from, to, setFrom, setIsFromComplete }: FromDateInputProps): React.JSX.Element {
  return (
    <M3DatePicker
      id="from"
      label="Dal"
      value={from}
      onChange={setFrom}
      onCompleteChange={setIsFromComplete}
      errorText="Periodo non valido"
      shouldDisableDate={(date) => date > to}
    />
  );
}
