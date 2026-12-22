"use client";
import { useSyncExternalStore } from "react";

// Reading preferences live in the browser, so a reload keeps them.
const listeners = new Set<() => void>();
const memory = new Map<string, string>();
function read(key: string) {
  try {
    return localStorage.getItem("fret." + key) ?? memory.get(key);
  } catch {
    return memory.get(key);
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
export function setPref(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem("fret." + key, value);
  } catch {
    // Private windows may refuse storage. The value still works until reload.
  }
  listeners.forEach((notify) => notify());
}
/** `detect` supplies a value for a visitor who has not chosen one yet. */
export function usePref(key: string, server: string, detect?: () => string) {
  return useSyncExternalStore(
    subscribe,
    () => read(key) ?? detect?.() ?? server,
    () => server,
  );
}
