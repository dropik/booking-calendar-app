import React from "react";
import { useTheme } from "@mui/material/styles";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import MuiSkeleton from "@mui/material/Skeleton";


export default function Skeleton(): React.JSX.Element {
  const theme = useTheme();
  const emptyFloors = [0, 1];

  return (
    <>
      {emptyFloors.map((floor) => {
        const emptyRooms = [0, 1];

        return (
          <Stack key={floor}>
            <Paper elevation={1} sx={{
              backgroundColor: theme.palette.surface1.main,
              p: "1rem",
              position: "relative",
              borderRadius: "0.75rem",
              boxSizing: "border-box",
              height: "8rem"
            }}>
              <Typography variant="headlineLarge"><MuiSkeleton width="8rem" /></Typography>
            </Paper>
            <Stack>
              {emptyRooms.map((room) => (
                <Stack key={room} sx={{
                  borderBottom: `1px solid ${theme.palette.outline.light}`,
                  p: "1rem",
                  height: "4.5rem",
                  boxSizing: "border-box"
                }}>
                  <Stack direction="row" sx={{
                    justifyContent: "space-between"
                  }}>
                    <Typography variant="titleLarge"><MuiSkeleton width="6rem" /></Typography>
                    <Typography variant="labelLarge"><MuiSkeleton width="10rem" /></Typography>
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </Stack>
        );
      })}
    </>
  );
}
