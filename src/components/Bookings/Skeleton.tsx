import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import MuiSkeleton from "@mui/material/Skeleton";
import React from "react";

export default function Skeleton(): React.JSX.Element {
  const theme = useTheme();
  const bookings = [0, 1, 2, 3];

  return (
    <>
      {bookings.map((booking) => (
        <Stack key={booking} direction="row" sx={{ pr: "1rem", pl: "1rem", height: "4.75rem" }}>
          <Box sx={{ flexBasis: "4rem", pr: "1rem", pt: "0.375rem" }}>
            <MuiSkeleton variant="circular" width="4rem" height="4rem" />
          </Box>
          <Stack sx={{ flexGrow: 1, justifyContent: "center" }}>
            <MuiSkeleton sx={{ fontSize: theme.typography.titleMedium.fontSize }} width="5rem" />
            <MuiSkeleton sx={{ fontSize: theme.typography.bodySmall.fontSize }} width="10rem" />
          </Stack>
          <Box sx={{ flexShrink: 1, textAlign: "right", pt: "1rem" }}>
            <MuiSkeleton sx={{ fontSize: theme.typography.bodySmall.fontSize }} width="3rem" />
          </Box>
        </Stack>
      ))}
    </>
  );
}
