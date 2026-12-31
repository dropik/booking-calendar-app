import React from "react";
import { styled, ThemePalettes } from "@mui/material/styles";
import Fab, { FabProps } from "@mui/material/Fab";

import { M3StateLayer } from "./M3Tints";

type ColorCombination = "primary" | "surface";

type FabTheme = {
  container: ThemePalettes,
  color: ThemePalettes,
};

const fabThemes: Record<ColorCombination, FabTheme> = {
  primary: {
    container: "primaryContainer",
    color: "onPrimaryContainer",
  },
  surface: {
    container: "surface",
    color: "primary",
  },
};

interface M3FabProps extends FabProps {
  elevation?: "normal" | "none";
  size?: "small" | "medium";
  colorCombination?: ColorCombination;
  dark?: boolean
}

const CustomizedFab = styled(Fab, {
  shouldForwardProp: (prop) => (prop !== "elevation") && (prop !== "colorCombination") && (prop !== "dark")
})<M3FabProps>(({ theme, size, elevation = "normal", colorCombination = "primary", dark }) => {
  const { container, color } = fabThemes[colorCombination];
  const lighting = dark ? "dark" : "light";
  const boxShadow = theme.shadows[elevation === "normal" ? 3 : 0];
  const length = size === "small" ? "2.5rem" : "3.5rem";

  return ({
    textTransform: "none",
    backgroundColor: `${theme.palette[container][lighting]} !important`,
    color: theme.palette[color][lighting],
    "& .state-layer": {
      backgroundColor: theme.palette.primary[lighting],
      opacity: 0
    },
    boxShadow,
    height: length,
    width: length,
    borderRadius: size === "small" ? "0.75rem" : "1rem",
    fontSize: "1.5rem",
    marginRight: "1rem",
    marginBottom: "1rem",
    ":hover": {
      boxShadow: theme.shadows[elevation === "normal" ? 4 : 2],
      "& .state-layer": {
        opacity: theme.opacities.hover
      }
    },
    ":focus-visible": {
      boxShadow,
      "& .state-layer": {
        opacity: theme.opacities.focus
      }
    },
    ":active": {
      boxShadow,
      "& .state-layer": {
        opacity: theme.opacities.press
      }
    }
  });
});

export default function M3Fab(props: M3FabProps): React.JSX.Element {
  return (
    <CustomizedFab {...props} disableFocusRipple>
      <M3StateLayer />
      {props.children}
    </CustomizedFab>
  );
}
