"use client";
import { useEffect, useRef, useState } from "react";
import type { Page, Song } from "@/catalog/model";
export type Config = {
  enabled: boolean;
  signed?: boolean;
  catalog?: boolean;
  google?: string;
};
export class Failure extends Error {
  constructor(public status: number) {
    super("Account request failed");
  }
}
/** Account state shared by the header, the song page and the saved list. */
export function useSession() {
  const [config, configure] = useState<Config>({ enabled: false }),
    [saved, setSaved] = useState<Song[]>();
  const pending = useRef<Promise<Song[]> | undefined>(undefined);
  useEffect(() => {
    fetch("/api/account")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(configure)
      .catch(() => {
        // The songbook stays usable when account services are down.
      });
  }, []);
  function expire() {
    configure((c) => ({ ...c, signed: false }));
    setSaved(undefined);
    pending.current = undefined;
  }
  async function request(action: string, data: object = {}) {
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Fret": "1" },
      body: JSON.stringify({ action, ...data }),
    });
    if (res.status === 401) expire();
    if (!res.ok) throw new Failure(res.status);
    return res.json();
  }
  /** Loads the whole saved list once and reuses it afterwards. */
  function library() {
    return (pending.current ??= (async () => {
      const all: Song[] = [];
      let cursor: string | undefined;
      do {
        const result: Page = await request("list", { cursor });
        all.push(...result.songs);
        if (result.nextCursor === cursor) break;
        cursor = result.nextCursor || undefined;
      } while (cursor);
      setSaved(all);
      return all;
    })().catch((e) => {
      pending.current = undefined;
      throw e;
    }));
  }
  async function toggle(song: Song) {
    const list = await library();
    const had = list.some((s) => s.id === song.id);
    const next = had ? list.filter((s) => s.id !== song.id) : [song, ...list];
    setSaved(next);
    pending.current = Promise.resolve(next);
    try {
      await request("favorite", { id: song.id, save: !had });
    } catch (e) {
      setSaved(list);
      pending.current = Promise.resolve(list);
      throw e;
    }
  }
  return {
    config,
    saved,
    request,
    library,
    toggle,
    signIn() {
      pending.current = undefined;
      setSaved(undefined);
      configure((c) => ({ ...c, signed: true }));
    },
    async signOut() {
      try {
        await request("logout");
      } finally {
        expire();
      }
    },
  };
}
export type Session = ReturnType<typeof useSession>;
