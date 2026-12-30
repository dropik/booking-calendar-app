export const parts = {
  state: {
    code: ["src/utils.ts", "src/api.ts", "src/redux/*.ts", "!src/redux/{hooks,store,root}.ts"],
    tests: ["tests/unit/**/*.test.ts"],
  },
  calendar: {
    code: [
      "src/components/{Table,SaveAndResetWidget,TopAppBar}/**/*.tsx", "src/redux/hooks.ts",
      // Stryker can not read it: a type and a component have the same name
      "!src/components/Table/Section/Floor/index.tsx",
    ],
    tests: ["tests/integration/{calendar,refresh}.test.tsx"],
  },
  tiles: {
    code: [
      "src/components/{Tile,ExpandableTile,Menu}/**/*.tsx",
      // as above
      "!src/components/ExpandableTile/Details/Client/index.tsx",
    ],
    tests: ["tests/integration/{calendar,tile-text}.test.tsx"],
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
    code: ["src/components/{Bookings,BookingDetails,Clients,AppDrawer}/**/*.tsx", "src/components/*.tsx"],
    tests: ["tests/integration/{session,bookings,clients}.test.tsx"],
  },
};
