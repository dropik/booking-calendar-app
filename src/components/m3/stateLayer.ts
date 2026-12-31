import { CSSObject, Theme } from "@mui/material/styles";

/**
 * The transparent layer that Material 3 lays over a component when it is under the mouse, has the focus of the keyboard or is pressed.
 * The component needs a position, because the layer covers it.
 */
export default function stateLayer(theme: Theme, color: string): CSSObject {
  return {
    "&::before": {
      content: "''",
      position: "absolute",
      inset: 0,
      borderRadius: "inherit",
      pointerEvents: "none",
      backgroundColor: color,
      opacity: 0,
    },
    "&:hover::before": {
      opacity: theme.opacities.hover,
    },
    // .focused is for a component whose menu is open
    "&:focus-visible::before, &.Mui-focusVisible::before, &.Mui-focused::before, &.focused::before": {
      opacity: theme.opacities.focus,
    },
    "&:active::before": {
      opacity: theme.opacities.press,
    },
  };
}
