import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type State = {
  /** The open page has changes that would be lost with it. */
  unsaved: boolean,
};

const initialState: State = {
  unsaved: false,
};

export const editsSlice = createSlice({
  name: "edits",
  initialState: initialState,
  reducers: {
    setUnsaved: (state, action: PayloadAction<boolean>) => {
      state.unsaved = action.payload;
    },
  }
});

export const { setUnsaved } = editsSlice.actions;

export default editsSlice.reducer;
