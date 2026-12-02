import type { byCSVviewer as initialize } from "./index.mjs";

declare global {
  var byCSVviewer: typeof initialize;
}
