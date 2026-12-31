import React from "react";
import { alpha, styled, ThemePalettes } from "@mui/material/styles";
import Button, { ButtonProps } from "@mui/material/Button";
import Typography from "@mui/material/Typography";

import { TileColor } from "../../redux/tilesSlice";
import { M3StateLayer } from "./M3Tints";

declare module "@mui/material/Button" {
  interface ButtonPropsColorOverrides extends Record<TileColor, true> {
    primary: true;
  }
}

export interface M3FilledButtonProps extends ButtonProps {
  color?: "primary" | TileColor;
  container?: boolean;
  iconOnly?: boolean;
}

const CustomizedButton = styled(Button, {
  shouldForwardProp: (prop) => prop !== "container" && prop !== "iconOnly"
})<M3FilledButtonProps>(({ theme, color = "primary", container, iconOnly }) => {
  const suffix = container ? "Container" : "";
  const backgroundColor = theme.palette[`${color}${suffix}`].main;
  const textColor = theme.palette[`on${color[0].toUpperCase()}${color.slice(1)}${suffix}` as ThemePalettes].main;

  return ({
    backgroundColor: `${backgroundColor} !important`,
    color: textColor,
    boxShadow: theme.shadows[0],
    textTransform: "none",
    height: "2.5rem",
    width: iconOnly ? "2.5rem" : undefined,
    minWidth: iconOnly ? "2.5rem" : "3rem",
    borderRadius: "1.25rem",
    paddingLeft: iconOnly ? 0 : "1.5rem",
    paddingRight: iconOnly ? 0 : "1.5rem",
    "& .state-layer": {
      backgroundColor: textColor,
      opacity: 0
    },
    ":disabled": {
      backgroundColor: alpha(theme.palette.onSurface.main, theme.opacities.disabledContainer),
      color: alpha(theme.palette.onSurface.main, theme.opacities.disabled)
    },
    "&:hover": {
      boxShadow: theme.shadows[1],
      "& .state-layer": {
        opacity: theme.opacities.hover
      }
    },
    "&:focus-visible": {
      boxShadow: theme.shadows[0],
      "& .state-layer": {
        opacity: theme.opacities.focus
      }
    },
    "&:active": {
      boxShadow: theme.shadows[0],
      "& .state-layer": {
        opacity: theme.opacities.hover
      }
    }
  });
});

export default function M3FilledButton(props: M3FilledButtonProps): React.JSX.Element {
  return (
    <CustomizedButton {...props} variant="contained" disableTouchRipple disableFocusRipple>
      <M3StateLayer />
      <Typography variant="labelLarge">
        {props.children}
      </Typography>
    </CustomizedButton>
  );
}
