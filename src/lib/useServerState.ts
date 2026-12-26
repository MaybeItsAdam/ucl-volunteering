"use client";

import { useState } from "react";

/**
 * State that starts as the server's data and can be changed here, taking the
 * server's copy again whenever it sends a new one (router.refresh, such as
 * pulling to refresh).
 */
export function useServerState<T>(fromServer: T) {
  const [seen, setSeen] = useState(fromServer);
  const [state, setState] = useState(fromServer);
  if (seen !== fromServer) {
    setSeen(fromServer);
    setState(fromServer);
  }
  return [state, setState] as const;
}
