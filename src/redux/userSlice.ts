import { PayloadAction, createSlice } from "@reduxjs/toolkit";
import { api } from "../api";

export type State = {
  username: string,
  visibleName?: string,
  structure: string,
  themeColor?: string,
  /** a colour that is being tried and is not saved */
  previewColor?: string,
};

const THEME_COLOR_STORAGE_NAME = "themeColor";

/** Gives a colour the form #RRGGBB, or undefined when it is not one. */
export function parseColor(text: string): string | undefined {
  const [, digits] = /^#?([0-9a-f]{6})$/i.exec(text.trim()) ?? [];
  return digits && `#${digits.toUpperCase()}`;
}

/** Keeps the colour for the next start, so that the page does not change it when the user arrives. */
function setThemeColor(state: State, color: string | undefined): void {
  state.themeColor = color;
  if (color) {
    window.localStorage.setItem(THEME_COLOR_STORAGE_NAME, color);
  } else {
    window.localStorage.removeItem(THEME_COLOR_STORAGE_NAME);
  }
}

const initialState: State = {
  username: "",
  structure: "",
  themeColor: parseColor(window.localStorage.getItem(THEME_COLOR_STORAGE_NAME) ?? ""),
};

export const userSlice = createSlice({
  name: "user",
  initialState: initialState,
  reducers: {
    previewColor: (state, { payload }: PayloadAction<string | undefined>) => {
      state.previewColor = payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(api.endpoints.getCurrentUser.matchFulfilled, (state, { payload }) => {
        state.username = payload.username;
        state.visibleName = payload.visibleName;
        state.structure = payload.structure;
        setThemeColor(state, payload.themeColor);
      })
      .addMatcher(api.endpoints.updateVisibleName.matchFulfilled, (state, action) => {
        state.visibleName = action.meta.arg.originalArgs.visibleName ?? undefined;
      })
      .addMatcher(api.endpoints.updateTheme.matchFulfilled, (state, action) => {
        setThemeColor(state, action.meta.arg.originalArgs.color ?? undefined);
      });
  }
});

export const { previewColor } = userSlice.actions;

export default userSlice.reducer;
