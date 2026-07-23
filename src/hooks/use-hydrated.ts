import { useEffect, useState } from "react";

/** True once the component has mounted on the client. Prevents SSR-time redirects when using client-only stores like zustand. */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => setH(true), []);
  return h;
}
