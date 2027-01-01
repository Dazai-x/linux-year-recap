// What kind of system each logo stands for.

/** How many of each: { linux, windows, mac }. */
export function countSystems(logos) {
  const n = { linux: 0, windows: 0, mac: 0 };
  for (const { os } of logos) n[os]++;
  return n;
}

/** Statistics count every version of macOS as one, so which one you run stays with you. */
export const shareId = (id) => (id.startsWith('macos') ? 'macos' : id);
