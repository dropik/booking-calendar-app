import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type State = {
  /** The parts of the page with changes that would be lost with it. */
  unsaved: string[],
};

const initialState: State = {
  unsaved: [],
};

export const editsSlice = createSlice({
  name: "edits",
  initialState: initialState,
  reducers: {
    addUnsaved: (state, action: PayloadAction<string>) => {
      state.unsaved.push(action.payload);
    },
    removeUnsaved: (state, action: PayloadAction<string>) => {
      state.unsaved = state.unsaved.filter(part => part !== action.payload);
    },
  }
});

export const { addUnsaved, removeUnsaved } = editsSlice.actions;

export default editsSlice.reducer;
