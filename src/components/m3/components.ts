import { ThemeOptions } from "@mui/material/styles";

import stateLayer from "./stateLayer";

/** How the components of Material UI look by default in Material 3. */
const components: ThemeOptions["components"] = {
  MuiAlert: {
    defaultProps: { elevation: 3 },
  },

  MuiAppBar: {
    defaultProps: { elevation: 0 },
    styleOverrides: {
      root: ({ theme }) => ({
        backgroundColor: theme.palette.surface.main,
        color: theme.palette.onSurface.main,
        alignItems: "center",
        justifyContent: "space-between",
      }),
    },
  },

  MuiChip: {
    styleOverrides: {
      root: ({ theme }) => ({
        backgroundColor: `${theme.palette.surface.main} !important`,
        color: theme.palette.onSurfaceVariant.main,
        boxShadow: "none !important",
        borderRadius: "0.5rem",
        overflow: "hidden",
        ...stateLayer(theme, theme.palette.onSurfaceVariant.main),
      }),
      label: ({ theme }) => ({
        position: "relative",
        paddingLeft: "1rem",
        paddingRight: "1rem",
        fontSize: theme.typography.labelLarge.fontSize,
        fontWeight: theme.typography.labelLarge.fontWeight,
        letterSpacing: theme.typography.labelLarge.letterSpacing,
      }),
    },
  },

  MuiDivider: {
    styleOverrides: {
      root: ({ theme }) => ({
        marginLeft: "1rem",
        marginRight: "1rem",
        backgroundColor: theme.palette.outline.main,
      }),
    },
  },

  MuiListItemButton: {
    styleOverrides: {
      root: ({ theme }) => ({
        paddingTop: 0,
        paddingBottom: 0,
        height: "3.5rem",
        borderRadius: "1.75rem",
        ...stateLayer(theme, theme.palette.onSurface.main),
        "&, &:hover, &.Mui-focusVisible": {
          backgroundColor: "transparent",
        },
        "&:active::before, &.Mui-selected::before": {
          backgroundColor: theme.palette.onSecondaryContainer.main,
        },
        "&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": {
          backgroundColor: theme.palette.secondaryContainer.main,
        },
      }),
    },
  },

  MuiListItemIcon: {
    styleOverrides: {
      root: ({ theme }) => ({
        minWidth: "auto",
        marginRight: "0.75rem",
        color: theme.palette.onSurfaceVariant.main,
        ".Mui-selected &": {
          color: theme.palette.onSecondaryContainer.main,
        },
      }),
    },
  },

  MuiListItemText: {
    defaultProps: {
      slotProps: { primary: { variant: "labelLarge" } },
    },
    styleOverrides: {
      root: ({ theme }) => ({
        color: theme.palette.onSurface.main,
        whiteSpace: "nowrap",
        ".MuiDrawer-root &": {
          color: theme.palette.onSurfaceVariant.main,
        },
        ".MuiDrawer-root .Mui-selected &": {
          color: theme.palette.onSecondaryContainer.main,
        },
      }),
    },
  },

  MuiListSubheader: {
    styleOverrides: {
      root: ({ theme }) => ({
        color: theme.palette.onSurfaceVariant.main,
        fontSize: theme.typography.titleSmall.fontSize,
        fontWeight: theme.typography.titleSmall.fontWeight,
        letterSpacing: theme.typography.titleSmall.letterSpacing,
      }),
    },
  },

  MuiMenuItem: {
    styleOverrides: {
      root: ({ theme }) => ({
        // the chosen entry of a list that was just opened
        "&.Mui-selected:focus:not(:hover)": {
          backgroundColor: theme.alpha(
            theme.palette.primary.main, theme.palette.action.selectedOpacity + theme.palette.action.focusOpacity),
        },
      }),
    },
  },

  MuiSkeleton: {
    defaultProps: { animation: "wave" },
  },
};

export default components;
