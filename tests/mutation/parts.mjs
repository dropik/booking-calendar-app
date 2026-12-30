// These only divide the space of a row among days and tiles, which needs a real layout: the golden tests cover it.
const LAYOUT = ["Table/Section/Floor/RoomsTable/**/{FreeSpace,FreeSpaceSwitch,GridRow}.tsx", "Tile/Size.tsx"].map(files => `!src/components/${files}`);

export const parts = {
  state: {
    code: ["src/utils.ts", "src/api.ts", "src/redux/*.ts", "!src/redux/{hooks,store,root}.ts"],
    tests: ["tests/unit/**/*.test.ts"],
  },
  calendar: {
    code: [
      "src/components/{Table,SaveAndResetWidget,TopAppBar/CalendarTopBar}/**/*.tsx", "src/redux/hooks.ts", ...LAYOUT,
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
      ...LAYOUT,
    ],
    tests: ["tests/integration/{calendar,tile-text,bookings}.test.tsx"],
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
    code: ["src/components/{Bookings,BookingDetails,Clients,AppDrawer,TopAppBar/UpperHeader}/**/*.tsx", "src/components/*.tsx"],
    tests: ["tests/integration/{session,bookings,clients}.test.tsx"],
  },
};
