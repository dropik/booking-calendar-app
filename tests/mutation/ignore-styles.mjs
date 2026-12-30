// Leaves out what only changes the appearance: the golden tests cover it, the tests used here can not see it.
import { declareValuePlugin, PluginKind } from "@stryker-mutator/api/plugin";

const STYLE_PROPS = new Set([
  "sx", "style", "styles", "elevation", "spacing", "variant", "className", "size", "color", "PaperProps", "MenuProps", "slotProps",
  "anchorOrigin", "transformOrigin", "timeout", "easing", "transitionDuration", "heightRem", "floating", "direction", "alignItems",
  "justifyContent", "fullWidth", "disableElevation", "autoComplete", "data-testid", "SlideProps", "TransitionProps",
]);

export const strykerPlugins = [
  declareValuePlugin(PluginKind.Ignore, "styles", {
    shouldIgnore(path) {
      if (path.isJSXAttribute() && STYLE_PROPS.has(path.node.name.name)) {
        return "Appearance is covered by the golden tests";
      }
      // sx inside of other properties, such as InputProps={{ sx: {...} }}
      if (path.isObjectProperty() && path.get("key").isIdentifier({ name: "sx" })) {
        return "Appearance is covered by the golden tests";
      }
      // styled(Button)(...)
      if (path.isCallExpression() && path.get("callee").isCallExpression() && path.get("callee.callee").isIdentifier({ name: "styled" })) {
        return "Appearance is covered by the golden tests";
      }
    },
  }),
];
