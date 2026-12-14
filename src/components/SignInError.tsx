"use client";

import { useSyncExternalStore } from "react";

const read = () => new URLSearchParams(window.location.search).get("error");

export function SignInError() {
  const error = useSyncExternalStore(() => () => {}, read, () => null);
  if (!error) return null;
  return <p className="mt-6 border-l-4 border-marker bg-card px-4 py-3 text-[15px]">{error}</p>;
}
