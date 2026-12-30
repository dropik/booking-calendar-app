export const parts = {
  state: {
    code: ["src/utils.ts", "src/redux/*.ts", "!src/redux/{hooks,store,root}.ts"],
    tests: ["tests/unit/**/*.test.ts"],
  },
  calendar: {
    code: [
      "src/components/{Table,Tile,ExpandableTile,Menu,SaveAndResetWidget,TopAppBar}/**/*.tsx", "src/redux/hooks.ts",
      // Stryker can not read these: a type and a component have the same name
      "!src/components/ExpandableTile/Details/Client/index.tsx", "!src/components/Table/Section/Floor/index.tsx",
    ],
    tests: ["tests/integration/{calendar,tile-text,refresh}.test.tsx"],
  },
  tools: {
    code: ["src/components/Tools/**/*.{ts,tsx}", "src/components/m3/{M3Page,M3ConfirmExitDialog,M3TargaAutocomplete}.tsx"],
    tests: ["tests/integration/{tools,istat}.test.tsx"],
  },
  settings: {
    code: ["src/components/Settings/**/*.tsx"],
    tests: ["tests/integration/settings.test.tsx"],
  },
  // the other files in components/m3 only change the appearance, which the golden tests cover
  pages: {
    code: ["src/api.ts", "src/components/{Bookings,BookingDetails,Clients,AppDrawer}/**/*.tsx", "src/components/*.tsx"],
    tests: ["tests/integration/{session,bookings,clients}.test.tsx"],
  },
};
