export type TrackSource = 'online' | 'local';

export type RepeatMode = 'off' | 'all' | 'one';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  artworkUrl?: string | null;
  source: TrackSource;
  localUri?: string | null;
  youtubeVideoId?: string | null;
  previewUrl?: string | null;
  downloadUrl?: string | null;
  accentColor?: string | null;
  createdAt?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  artworkUrl?: string | null;
  accentColor?: string | null;
  createdAt: number;
  trackCount: number;
}

export interface CatalogAlbum {
  id: string;
  title: string;
  artist: string;
  artworkUrl?: string | null;
  releaseYear?: string;
  trackCount?: number;
  genre?: string;
}

export interface CatalogArtist {
  id: string;
  name: string;
  genre?: string;
  artworkUrl?: string | null;
}

export interface CatalogSearchResult {
  tracks: Track[];
  albums: CatalogAlbum[];
  artists: CatalogArtist[];
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  tracks: Track[];
  likedTrackIds: { trackId: string; likedAt: number }[];
  playlists: Omit<Playlist, 'trackCount'>[];
  playlistTracks: {
    playlistId: string;
    trackId: string;
    position: number;
    addedAt: number;
  }[];
  youtubeCache: {
    cacheKey: string;
    videoId: string;
    resolvedAt: number;
  }[];
}
