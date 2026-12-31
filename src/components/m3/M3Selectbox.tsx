import React, { forwardRef } from "react";
import { alpha, styled } from "@mui/material/styles";
import Typography from "@mui/material/Typography";

import Select, { SelectProps } from "@mui/material/Select";

import stateLayer from "./stateLayer";

const CustomizedSelect = styled(Select<number>)(({ theme }) => ({
  textTransform: "none",
  height: "2.5rem",
  borderRadius: "1.25rem",
  paddingLeft: "0.75rem",
  paddingRight: "0.75rem",
  overflow: "hidden",
  "& .MuiSelect-select": {
    height: "100%",
    boxSizing: "border-box",
    padding: 0,
    paddingRight: "1.375rem !important",
    display: "flex",
    alignItems: "center",
    color: theme.palette.onSurface.main,
  },
  "& .MuiOutlinedInput-notchedOutline": {
    border: "none !important",
  },
  ...stateLayer(theme, theme.palette.primary.main),
  "& .MuiSvgIcon-root": {
    fontSize: "1.125rem",
    color: theme.palette.onSurface.main,
  },
  "&:disabled": {
    color: alpha(theme.palette.onSurface.main, theme.opacities.disabled)
  },
  "&:hover": {
    backgroundColor: "inherit",
  }
}));

const M3Selectbox = forwardRef<HTMLInputElement, SelectProps<number>>(function M3Selectbox(props, ref): React.JSX.Element {
  return (
    <CustomizedSelect
      ref={ref}
      renderValue={(value) => (
        <Typography variant="labelLarge">
          {`${value} Giorni`}
        </Typography>
      )}
      {...props}
    />
  );
});

export default M3Selectbox;
