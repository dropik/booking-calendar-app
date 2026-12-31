import { ThemeOptions } from "@mui/material/styles";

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
        "&::before": {
          position: "absolute",
          inset: 0,
          content: "' '",
          backgroundColor: theme.palette.onSurfaceVariant.main,
          opacity: 0,
        },
        "&:hover::before": {
          opacity: theme.opacities.hover,
        },
        "&:focus-visible::before": {
          opacity: theme.opacities.focus,
        },
        "&:active::before": {
          opacity: theme.opacities.press,
        },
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
