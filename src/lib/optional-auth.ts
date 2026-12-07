/** Public RPCs must remain usable when browser auth is not configured.
 * Protected RPCs still validate authentication on the server. */
export async function optionalAuthHeaders(
  url: string | undefined,
  key: string | undefined,
  getAccessToken: () => Promise<string | undefined>,
): Promise<Record<string, string>> {
  if (!url || !key) return {};
  const token = await getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}