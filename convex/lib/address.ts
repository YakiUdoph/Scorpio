/** A local Convex deployment gives files an address that only works on the same computer. */
export function isLocalAddress(url: string): boolean {
  return /^(localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1\])$/.test(new URL(url).hostname);
}
