/** Client-veilige YouTube-hulpfuncties (geen API-key). */

export function isYoutubeItem(item: { contentSource?: string; id?: string }): boolean {
  return item.contentSource === "youtube" || (item.id?.startsWith("yt-") ?? false);
}

export function youtubeEmbedUrl(videoId: string, startSec = 0): string {
  const base = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
  if (startSec > 0) return `${base}?start=${Math.floor(startSec)}`;
  return base;
}

export function youtubeVideoIdFromItem(item: {
  youtubeId?: string | null;
  id?: string;
  playerLoc?: string | null;
}): string | null {
  if (item.youtubeId) return item.youtubeId;
  if (item.id?.startsWith("yt-")) return item.id.slice(3);
  const m = item.playerLoc?.match(/embed\/([^?&]+)/);
  return m?.[1] ?? null;
}
