import React, { useState } from "react";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDownOutlined";
import Box from "@mui/material/Box";
import { SelectChangeEvent } from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import { useTheme } from "@mui/material/styles";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { usePickerContext } from "@mui/x-date-pickers/hooks";
import ChevronLeftOutlined from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlined from "@mui/icons-material/ChevronRightOutlined";

import M3TextButton from "../../m3/M3TextButton";
import M3IconButton from "../../m3/M3IconButton";
import { getPickerProps } from "../../m3/M3DatePicker";
import M3Selectbox from "../../m3/M3Selectbox";

import { Utils } from "../../../utils";
import { useAppDispatch, useColumns, useLeftmostDate } from "../../../redux/hooks";
import * as TableSlice from "../../../redux/tableSlice";

export default function DateInput(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const leftmostDate = useLeftmostDate();
  const columns = useColumns();
  const [open, setOpen] = useState(false);
  const theme = useTheme();

  function tryUpdateDate(date: Date | null): void {
    if (date) {
      setOpen(false);
      dispatch(TableSlice.changeDate({ date: Utils.dateToString(date) }));
    }
  }

  function tryUpdateColumns(event: SelectChangeEvent<number>): void {
    const columns = event.target.value as number;
    if (columns > 0) {
      dispatch(TableSlice.updateColums({ columns }));
    }
  }

  function goNext() {
    dispatch(TableSlice.goNext());
  }

  function goPrev() {
    dispatch(TableSlice.goPrev());
  }

  return (
    <Box sx={{
      display: "flex",
      justifyContent: "center",
      gap: "0.5rem",
      alignItems: "center",
    }}>
      <Box sx={{
        display: "flex",
      }}>
        <M3IconButton aria-label="Periodo precedente" onClick={goPrev}>
          <ChevronLeftOutlined />
        </M3IconButton>
        <M3IconButton aria-label="Periodo successivo" onClick={goNext}>
          <ChevronRightOutlined />
        </M3IconButton>
      </Box>
      <DatePicker
        value={new Date(leftmostDate)}
        onChange={tryUpdateDate}
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        slots={{ field: PeriodButton }}
        slotProps={{
          ...getPickerProps(theme),
          popper: { placement: "bottom-end" },
        }}
      />
      <M3Selectbox value={columns} onChange={tryUpdateColumns} inputProps={{ "aria-label": "Giorni da mostrare" }}>
        <MenuItem value={15}>15 Giorni</MenuItem>
        <MenuItem value={30}>30 Giorni</MenuItem>
        <MenuItem value={45}>45 Giorni</MenuItem>
        <MenuItem value={60}>60 Giorni</MenuItem>
      </M3Selectbox>
    </Box>
  );
}

/** Shows the months in the calendar, and opens the date picker that it belongs to. */
function PeriodButton(): React.JSX.Element {
  const { open, setOpen, triggerRef } = usePickerContext();
  const leftmostDate = useLeftmostDate();
  const columns = useColumns();

  const leftmostDateObj = new Date(leftmostDate);
  const rightmostDateObj = new Date(leftmostDate);
  rightmostDateObj.setDate(rightmostDateObj.getDate() + columns - 1);
  let leftmostMonth = leftmostDateObj.toLocaleDateString("it", { month: "long" });
  if (leftmostMonth.length > 4) {
    leftmostMonth = leftmostDateObj.toLocaleDateString("it", { month: "short" });
  }
  leftmostMonth = `${leftmostMonth[0].toLocaleUpperCase()}${leftmostMonth.substring(1)}`;
  let rightmostMonth = rightmostDateObj.toLocaleDateString("it", { month: "long" });
  if (rightmostMonth.length > 4) {
    rightmostMonth = rightmostDateObj.toLocaleDateString("it", { month: "short" });
  }
  rightmostMonth = `${rightmostMonth[0].toLocaleUpperCase()}${rightmostMonth.substring(1)}`;
  const leftmostYear = leftmostDateObj.getFullYear();
  const rightmostYear = rightmostDateObj.getFullYear();
  let dateString: string;
  if (leftmostYear === rightmostYear) {
    if (leftmostMonth === rightmostMonth) {
      dateString = `${leftmostMonth} ${leftmostYear}`;
    } else {
      dateString = `${leftmostMonth} - ${rightmostMonth} ${leftmostYear}`;
    }
  } else {
    dateString = `${leftmostMonth} ${leftmostYear} - ${rightmostMonth} ${rightmostYear}`;
  }

  return (
    <M3TextButton
      ref={triggerRef as React.Ref<HTMLButtonElement>}
      onClick={() => setOpen(true)}
      focused={open}
      endIcon={<ArrowDropDownIcon />}
    >
      {dateString}
    </M3TextButton>
  );
}
