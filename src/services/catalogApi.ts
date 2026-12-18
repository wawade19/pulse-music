import { getCachedYouTubeId, setCachedYouTubeId } from '@/db/database';
import type { CatalogAlbum, CatalogArtist, CatalogSearchResult, Track } from '@/types/music';

interface ItunesTrackItem {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  releaseDate?: string;
  trackCount?: number;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

function upgradeArtwork(url?: string): string | null {
  if (!url) return null;
  return url.replace(/100x100bb/g, '600x600bb');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function mapItunesTrack(item: ItunesTrackItem): Track | null {
  if (!item.trackId || !item.trackName || !item.artistName) return null;
  return {
    id: `itunes_${item.trackId}`,
    title: item.trackName,
    artist: item.artistName,
    album: item.collectionName ?? 'Single',
    durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
    artworkUrl: upgradeArtwork(item.artworkUrl100),
    source: 'online',
    previewUrl: item.previewUrl ?? null,
  };
}

/**
 * Free, zero-API-key catalog search powered by the public iTunes Search API.
 * Returns crisp Spotify-style tracks, albums, and artists with 600x600 artwork
 * without spending any YouTube Data API quota.
 */
export async function searchCatalog(query: string): Promise<CatalogSearchResult> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { tracks: [], albums: [], artists: [] };
  }

  const encoded = encodeURIComponent(cleanQuery);
  const [tracksRes, albumsRes] = await Promise.all([
    fetch(`https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&limit=25`),
    fetch(`https://itunes.apple.com/search?term=${encoded}&media=music&entity=album&limit=10`),
  ]);

  if (!tracksRes.ok) {
    throw new Error(`Catalog search failed (${tracksRes.status})`);
  }

  const tracksJson = (await tracksRes.json()) as { results?: ItunesTrackItem[] };
  const albumsJson = albumsRes.ok
    ? ((await albumsRes.json()) as { results?: ItunesTrackItem[] })
    : { results: [] };

  const tracks: Track[] = [];
  const artistMap = new Map<string, CatalogArtist>();

  for (const item of tracksJson.results ?? []) {
    const mapped = mapItunesTrack(item);
    if (mapped) {
      tracks.push(mapped);
    }
    if (item.artistId && item.artistName && !artistMap.has(String(item.artistId))) {
      artistMap.set(String(item.artistId), {
        id: String(item.artistId),
        name: item.artistName,
        genre: item.primaryGenreName,
        artworkUrl: upgradeArtwork(item.artworkUrl100),
      });
    }
  }

  const albums: CatalogAlbum[] = [];
  for (const item of albumsJson.results ?? []) {
    if (!item.collectionId || !item.collectionName || !item.artistName) continue;
    albums.push({
      id: String(item.collectionId),
      title: item.collectionName,
      artist: item.artistName,
      artworkUrl: upgradeArtwork(item.artworkUrl100),
      releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
      trackCount: item.trackCount,
      genre: item.primaryGenreName,
    });
  }

  return {
    tracks,
    albums,
    artists: Array.from(artistMap.values()).slice(0, 10),
  };
}

export async function fetchAlbumTracks(collectionId: string): Promise<{
  album: CatalogAlbum | null;
  tracks: Track[];
}> {
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=song`
  );
  if (!res.ok) {
    throw new Error(`Failed to load album (${res.status})`);
  }
  const data = (await res.json()) as { results?: ItunesTrackItem[] };
  const results = data.results ?? [];
  const collectionItem = results.find((r) => r.wrapperType === 'collection');
  const album: CatalogAlbum | null =
    collectionItem && collectionItem.collectionId && collectionItem.collectionName
      ? {
          id: String(collectionItem.collectionId),
          title: collectionItem.collectionName,
          artist: collectionItem.artistName ?? 'Unknown Artist',
          artworkUrl: upgradeArtwork(collectionItem.artworkUrl100),
          releaseYear: collectionItem.releaseDate?.slice(0, 4),
          trackCount: collectionItem.trackCount,
          genre: collectionItem.primaryGenreName,
        }
      : null;

  const tracks = results
    .filter((r) => r.wrapperType === 'track' && r.kind === 'song')
    .map(mapItunesTrack)
    .filter((t): t is Track => t !== null);

  return { album, tracks };
}

export async function fetchArtistTopTracks(artistId: string): Promise<Track[]> {
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=song&limit=25`
  );
  if (!res.ok) {
    throw new Error(`Failed to load artist tracks (${res.status})`);
  }
  const data = (await res.json()) as { results?: ItunesTrackItem[] };
  return (data.results ?? [])
    .filter((r) => r.wrapperType === 'track' && r.kind === 'song')
    .map(mapItunesTrack)
    .filter((t): t is Track => t !== null);
}

/**
 * Direct YouTube Data API v3 search for covers, remixes, live sessions, etc.
 */
export async function searchYouTubeDirect(query: string, apiKey: string): Promise<Track[]> {
  const cleanKey = apiKey.trim();
  const cleanQuery = query.trim();
  if (!cleanKey || !cleanQuery) return [];

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: '15',
    q: cleanQuery,
    key: cleanKey,
  });

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 403) {
      throw new Error('YouTube API quota exceeded or key restricted (403).');
    }
    throw new Error(`YouTube search failed (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = (await res.json()) as { items?: YouTubeSearchItem[] };
  const tracks: Track[] = [];

  for (const item of data.items ?? []) {
    const videoId = item.id?.videoId;
    const title = item.snippet?.title ? decodeHtmlEntities(item.snippet.title) : null;
    const artist = item.snippet?.channelTitle
      ? decodeHtmlEntities(item.snippet.channelTitle.replace(/\s*-\s*Topic$/i, ''))
      : 'YouTube';
    if (!videoId || !title) continue;

    const thumb =
      item.snippet?.thumbnails?.high?.url ??
      item.snippet?.thumbnails?.medium?.url ??
      item.snippet?.thumbnails?.default?.url ??
      null;

    tracks.push({
      id: `yt_${videoId}`,
      title,
      artist,
      album: 'YouTube',
      durationSec: 0,
      artworkUrl: thumb,
      source: 'online',
      youtubeVideoId: videoId,
    });
  }

  return tracks;
}

/**
 * Resolves a catalog track to an embeddable YouTube video ID.
 * Checks track.youtubeVideoId and SQLite cache first so replays spend 0 API quota.
 */
export async function resolveTrackToYouTube(
  track: Track,
  apiKey: string | null
): Promise<string | null> {
  if (track.youtubeVideoId) {
    return track.youtubeVideoId;
  }

  const cached = await getCachedYouTubeId(track.artist, track.title);
  if (cached) {
    return cached;
  }

  const cleanKey = apiKey?.trim();
  if (!cleanKey) {
    return null;
  }

  const query = `${track.artist} ${track.title} official audio`;
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10',
    videoEmbeddable: 'true',
    maxResults: '3',
    q: query,
    key: cleanKey,
  });

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
  if (!res.ok) {
    if (res.status === 403) {
      throw new Error('YouTube daily quota reached or invalid API key.');
    }
    throw new Error(`YouTube lookup failed (${res.status})`);
  }

  const data = (await res.json()) as { items?: YouTubeSearchItem[] };
  const videoId = data.items?.find((item) => item.id?.videoId)?.id?.videoId ?? null;
  if (videoId) {
    await setCachedYouTubeId(track.artist, track.title, videoId, track.id);
  }
  return videoId;
}
