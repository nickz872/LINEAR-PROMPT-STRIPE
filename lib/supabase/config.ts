/** Missing configuration is possible in a fresh preview with no project secrets. */
export function isAuthConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key?.trim() || key.trim().startsWith("sb_secret_")) return false;

  try {
    const address = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname);
    return !address.username && !address.password &&
      (address.protocol === "https:" || (local && address.protocol === "http:"));
  } catch {
    return false;
  }
}
