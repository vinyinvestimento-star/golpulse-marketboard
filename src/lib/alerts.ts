/** A subscriber receives a given market alert at most once. */
export function selectNewAlerts<T extends { market_id: string }>(
  alerts: T[],
  deliveredMarketIds: ReadonlySet<string>,
): T[] {
  return alerts.filter((alert) => !deliveredMarketIds.has(alert.market_id));
}

export function escapeTelegramHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
