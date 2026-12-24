// Relative to the staged widgets directory, including deployments under BASE_URL.
// Import the CSP ESM build only on demand. Never start a document-wide scanner.
import Alpine from "../../vendor/alpine/csp.mjs";

export function mountViewState(initial, reflect) {
  const state = Alpine.reactive({ current: initial });
  let active = true;
  const effect = Alpine.effect(() => {
    // A scheduled microtask can still run after release().
    if (active) reflect(state.current);
  });
  return {
    state,
    dispose() {
      if (!active) return;
      active = false;
      Alpine.release(effect);
    },
  };
}
