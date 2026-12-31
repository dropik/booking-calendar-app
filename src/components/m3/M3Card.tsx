import { styled } from "@mui/material/styles";
import Card, { CardProps } from "@mui/material/Card";

import stateLayer from "./stateLayer";

interface M3CardProps extends CardProps {
  borderRadius?: string
}

const M3Card = styled(Card, {
  shouldForwardProp: (prop) => prop !== "borderRadius"
})<M3CardProps>(({ theme, borderRadius = "0.75rem" }) => ({
  position: "relative",
  borderRadius,
  overflow: "visible",
  padding: "1rem",
  backgroundColor: theme.palette.surface1.main,
  boxShadow: theme.shadows[1],
  ...stateLayer(theme, theme.palette.onSurface.main),
  ":hover": {
    backgroundColor: theme.palette.surface2.main,
    boxShadow: theme.shadows[2]
  },
  ":focus-visible, :active": {
    backgroundColor: theme.palette.surface1.main,
    boxShadow: theme.shadows[1]
  }
}));

export default M3Card;
