import React, { useState } from "react";
import { alpha, Theme, useTheme } from "@mui/material/styles";
import { DatePicker, DatePickerSlotProps } from "@mui/x-date-pickers/DatePicker";

import { Utils } from "../../utils";

type M3DatePickerProps = {
  id?: string,
  label?: string,
  /** year-month-day */
  value: string,
  /** Gets every date that was chosen or written, also when it is disabled. */
  onChange: (value: string) => void,
  /** False while a date is being written. */
  onCompleteChange?: (isComplete: boolean) => void,
  errorText?: string,
  shouldDisableDate?: (date: string) => boolean,
};

export default function M3DatePicker({ id, label, value, onChange, onCompleteChange, errorText, shouldDisableDate }: M3DatePickerProps): React.JSX.Element {
  const theme = useTheme();
  // What is in the field can be incomplete, while the value is always a date.
  const [date, setDate] = useState<Date | null>(new Date(value));
  const [lastValue, setLastValue] = useState(value);
  const hasError = !isAllowed(date);

  if (value !== lastValue) {
    setLastValue(value);
    setDate(new Date(value));
  }

  function isAllowed(date: Date | null): boolean {
    return isDate(date) && !shouldDisableDate?.(Utils.dateToString(date));
  }

  // The errors are not taken from onError: it is called in an effect, and one more render at that moment makes the field forget
  // what is written by somebody who types fast.
  return (
    <DatePicker
      label={label}
      value={date}
      format="dd/MM/yyyy"
      onChange={(newDate) => {
        setDate(newDate);
        // Each part that is written changes the date, but it is complete only when the field is left or a wrong date was corrected.
        onCompleteChange?.(date !== null && !isNaN(date.getTime()) && hasError && isAllowed(newDate));
        if (isDate(newDate)) {
          const newValue = Utils.dateToString(newDate);
          setLastValue(newValue);
          onChange(newValue);
        }
      }}
      onAccept={(_, { source }) => {
        if (source === "view") {
          onCompleteChange?.(true);
        }
      }}
      shouldDisableDate={shouldDisableDate && (day => shouldDisableDate(Utils.dateToString(day)))}
      slotProps={{
        textField: {
          id,
          // otherwise also true while the calendar is open
          focused: undefined,
          onBlur: () => onCompleteChange?.(isDate(date)),
          error: hasError,
          helperText: hasError ? errorText : undefined,
          sx: {
            width: "16.625rem",
            minWidth: 0,
            "& .MuiPickersInputBase-sectionsContainer": { width: 0, flexGrow: 1 },
          },
        },
        ...getPickerProps(theme),
        // in the middle of the text, which leaves out the button
        popper: { placement: "bottom", modifiers: [{ name: "offset", options: { offset: [-25, 0] } }] },
      }}
    />
  );
}

/** False for a date with missing parts, and for one whose year is still being written. */
function isDate(date: Date | null): date is Date {
  return date !== null && date.getFullYear() >= 1900 && date.getFullYear() < 2100;
}

/** The appearance of the calendar that opens. */
export function getPickerProps(theme: Theme): DatePickerSlotProps {
  return {
    previousIconButton: { size: "small" },
    nextIconButton: { size: "small" },
    desktopPaper: {
      elevation: 2,
      sx: {
        backgroundColor: theme.palette.surface.main,
        color: theme.palette.onSurface.main,
        borderRadius: "0.25rem",
        "::after": {
          content: "' '",
          pointerEvents: "none",
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: theme.palette.primary.light,
          opacity: theme.opacities.surface2,
          borderRadius: "0.25rem",
          zIndex: 9999
        },
        "& .MuiSvgIcon-root": {
          color: theme.palette.onSurfaceVariant.main,
          fontSize: "1.5rem"
        },
        "& .MuiPickersCalendarHeader-root": {
          mt: "1rem",
          mb: "0.5rem",
          minHeight: "1.875rem",
          maxHeight: "1.875rem"
        },
        "& .MuiPickerDay-root": {
          lineHeight: theme.typography.caption.lineHeight,
          "&:focus:not(.Mui-selected, :hover)": {
            backgroundColor: alpha(theme.palette.action.active, theme.palette.action.hoverOpacity)
          }
        },
        "& .MuiDateCalendar-viewTransitionContainer": {
          borderTop: `0.0625rem solid ${theme.palette.surfaceVariant.main}`
        },
        "& > div > div": {
          maxHeight: "22.4375rem",
          "& .MuiDateCalendar-root": {
            height: "20.9375rem",
            maxHeight: "22.4375rem"
          }
        },
        "& .MuiButtonBase-root,button": {
          color: theme.palette.onSurface.main,
          lineHeight: theme.typography.labelLarge,
          fontSize: theme.typography.labelLarge,
          fontWeight: theme.typography.labelLarge,
          letterSpacing: theme.typography.labelLarge,
          "&:hover": {
            backgroundColor: alpha(theme.palette.onSurface.main, theme.opacities.hover)
          },
          "&.Mui-disabled": {
            color: theme.palette.onSurface.light,
            opacity: 0.38
          },
          "&.Mui-selected": {
            backgroundColor: theme.palette.primary.main,
            color: theme.palette.onPrimary.main,
            "&:hover": {
              boxShadow: theme.shadows[1],
              backgroundColor: theme.palette.primary.main
            },
            "&:focus": {
              backgroundColor: theme.palette.primary.main
            },
            "&:focus-visible": {
              boxShadow: theme.shadows[0],
              backgroundColor: theme.palette.primary.main
            },
            "&:active": {
              backgroundColor: theme.palette.primary.main
            }
          }
        }
      }
    }
  };
}
