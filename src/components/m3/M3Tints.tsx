import React from "react";
import Box, { BoxProps } from "@mui/material/Box";

export function M3SurfaceTint({ sx, ...props }: BoxProps): React.JSX.Element {
  return (
    <Box {...props} className="surface-tint" sx={{
      position: "absolute",
      pointerEvents: "none",
      borderRadius: "inherit",
      inset: 0,
      ...sx
    }} />
  );
}
