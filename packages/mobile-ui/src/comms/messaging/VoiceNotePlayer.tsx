import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, Pause, Play } from "lucide-react-native";
import { toInlineCommsMediaUrl } from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";

interface ExpoAudioPlayerLike {
  play: () => void;
  pause: () => void;
  seekTo?: (seconds: number) => Promise<void> | void;
  remove?: () => void;
  playing?: boolean;
  currentTime?: number;
  duration?: number;
  addListener?: (
    event: string,
    cb: (status: {
      playing?: boolean;
      didJustFinish?: boolean;
      error?: string;
      reason?: string;
    }) => void,
  ) => { remove: () => void };
}

interface LegacyFileSystemLike {
  cacheDirectory?: string | null;
  downloadAsync?: (
    uri: string,
    fileUri: string,
    options?: { headers?: Record<string, string> },
  ) => Promise<{ uri: string; status: number }>;
  deleteAsync?: (fileUri: string, options?: { idempotent?: boolean }) => Promise<void>;
}

function hashShortUrl(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function guessAudioExtFromUrl(rawUrl: string): string {
  const lower = rawUrl.toLowerCase();
  if (lower.includes(".webm")) return "webm";
  if (lower.includes(".ogg")) return "ogg";
  if (lower.includes(".mp3")) return "mp3";
  if (lower.includes(".wav")) return "wav";
  return "m4a";
}

function resolveOptionalLegacyFileSystem(): LegacyFileSystemLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const legacy = require("expo-file-system/legacy") as LegacyFileSystemLike | undefined;
    if (legacy?.cacheDirectory && typeof legacy.downloadAsync === "function") {
      return legacy;
    }
  } catch {
    // Optional dependency (only linked in campus app or when expo-file-system/legacy exists)
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-file-system") as LegacyFileSystemLike | undefined;
    if (mod?.cacheDirectory && typeof mod.downloadAsync === "function") {
      return mod;
    }
  } catch {
    // Ignore when expo-file-system is unavailable
  }
  return null;
}

export function VoiceNotePlayer({
  url,
  authToken,
  isMine,
  palette,
  onFallbackOpen,
}: {
  url: string;
  authToken?: string;
  isMine: boolean;
  palette: MessagingPalette;
  onFallbackOpen: () => void;
}) {
  const inlineUrl = useMemo(() => toInlineCommsMediaUrl(url), [url]);
  const [webBlobUrl, setWebBlobUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const playerRef = useRef<ExpoAudioPlayerLike | null>(null);
  const subRef = useRef<{ remove: () => void } | null>(null);
  const finishedRef = useRef(false);
  const localCacheUriRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || !inlineUrl) return;
    let active = true;
    let createdObjUrl: string | null = null;
    if (!authToken) {
      setWebBlobUrl(inlineUrl);
      return;
    }
    void fetch(inlineUrl, { headers: { Authorization: `Bearer ${authToken}` } })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (blob) {
          createdObjUrl = URL.createObjectURL(blob);
          setWebBlobUrl(createdObjUrl);
        } else {
          setWebBlobUrl(inlineUrl);
        }
      })
      .catch(() => {
        if (active) setWebBlobUrl(inlineUrl);
      });
    return () => {
      active = false;
      if (createdObjUrl) URL.revokeObjectURL(createdObjUrl);
    };
  }, [authToken, inlineUrl]);

  useEffect(() => {
    finishedRef.current = false;
    setPlaying(false);
    setErrorMsg(null);
    return () => {
      subRef.current?.remove();
      subRef.current = null;
      try {
        playerRef.current?.pause();
        playerRef.current?.remove?.();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
      const staleCacheUri = localCacheUriRef.current;
      localCacheUriRef.current = null;
      if (staleCacheUri) {
        const fs = resolveOptionalLegacyFileSystem();
        void fs?.deleteAsync?.(staleCacheUri, { idempotent: true }).catch(() => {});
      }
    };
  }, [inlineUrl, authToken]);

  if (Platform.OS === "web") {
    return (
      <View style={styles.audioWebWrap}>
        {webBlobUrl ? (
          React.createElement("audio", {
            controls: true,
            preload: "metadata",
            src: webBlobUrl,
            onError: () => setErrorMsg("Unable to play audio"),
            style: { height: 32, maxWidth: 220 },
          })
        ) : (
          <View style={styles.fileRow}>
            <ActivityIndicator size="small" color={isMine ? "#FFFFFF" : palette.accent} />
            <Text style={[styles.fileMeta, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}>
              Loading voice note...
            </Text>
          </View>
        )}
        {errorMsg ? (
          <Text style={[styles.fileMeta, { color: isMine ? "#FECACA" : "#DC2626" }]}>
            {errorMsg}
          </Text>
        ) : null}
      </View>
    );
  }

  const disposeCurrentPlayer = () => {
    subRef.current?.remove();
    subRef.current = null;
    try {
      playerRef.current?.pause();
      playerRef.current?.remove?.();
    } catch {
      // Ignore cleanup failures
    }
    playerRef.current = null;
  };

  const handleTogglePlay = async () => {
    setErrorMsg(null);
    if (playerRef.current && playing) {
      try {
        playerRef.current.pause();
      } catch {
        // Ignore
      }
      setPlaying(false);
      return;
    }
    if (playerRef.current && !playing) {
      try {
        const dur = playerRef.current.duration;
        const pos = playerRef.current.currentTime;
        const atEnd =
          finishedRef.current ||
          (typeof dur === "number" && dur > 0 && typeof pos === "number" && pos >= dur - 0.15);
        if (atEnd && typeof playerRef.current.seekTo === "function") {
          await Promise.resolve(playerRef.current.seekTo(0));
        }
        finishedRef.current = false;
        playerRef.current.play();
        setPlaying(true);
        return;
      } catch {
        disposeCurrentPlayer();
      }
    }

    setLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const expoAudio = require("expo-audio") as {
        setAudioModeAsync?: (mode: {
          allowsRecording?: boolean;
          playsInSilentMode?: boolean;
          shouldRouteThroughEarpiece?: boolean;
        }) => Promise<void>;
        createAudioPlayer?: (source: {
          uri: string;
          headers?: Record<string, string>;
        }) => ExpoAudioPlayerLike;
      };
      if (typeof expoAudio.createAudioPlayer !== "function") {
        onFallbackOpen();
        return;
      }
      await expoAudio.setAudioModeAsync?.({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldRouteThroughEarpiece: false,
      });

      let playUri = inlineUrl;
      let useHeaders = Boolean(authToken);
      if (authToken && /^https?:\/\//i.test(inlineUrl)) {
        const fs = resolveOptionalLegacyFileSystem();
        if (fs?.cacheDirectory && fs.downloadAsync) {
          try {
            const targetUri = `${fs.cacheDirectory}voice-${hashShortUrl(inlineUrl)}.${guessAudioExtFromUrl(inlineUrl)}`;
            const dl = await fs.downloadAsync(inlineUrl, targetUri, {
              headers: { Authorization: `Bearer ${authToken}` },
            });
            if (dl && (dl.status === 200 || dl.status === 206) && dl.uri) {
              localCacheUriRef.current = dl.uri;
              playUri = dl.uri;
              useHeaders = false;
            }
          } catch {
            // Fall back to direct streaming with Authorization header
          }
        }
      }

      disposeCurrentPlayer();
      finishedRef.current = false;
      const player = expoAudio.createAudioPlayer({
        uri: playUri,
        ...(useHeaders && authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : {}),
      });
      playerRef.current = player;
      if (typeof player.addListener === "function") {
        subRef.current = player.addListener("playbackStatusUpdate", (status) => {
          if (status.error || status.reason) {
            finishedRef.current = false;
            setPlaying(false);
            setErrorMsg("Playback error — tap to retry");
            disposeCurrentPlayer();
            return;
          }
          if (status.didJustFinish) {
            finishedRef.current = true;
            setPlaying(false);
          } else if (typeof status.playing === "boolean") {
            setPlaying(status.playing);
          }
        });
      }
      player.play();
      setPlaying(true);
    } catch {
      disposeCurrentPlayer();
      setErrorMsg("Unable to play audio");
      onFallbackOpen();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Pressable
      onPress={() => void handleTogglePlay()}
      accessibilityRole="button"
      accessibilityLabel={playing ? "Pause voice note" : "Play voice note"}
      style={styles.fileRow}
    >
      <View
        style={[
          styles.fileIcon,
          { backgroundColor: isMine ? "rgba(255,255,255,0.22)" : palette.avatarBg },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={isMine ? "#FFFFFF" : palette.accent} />
        ) : playing ? (
          <Pause size={15} color={isMine ? "#FFFFFF" : palette.accent} />
        ) : (
          <Play size={15} color={isMine ? "#FFFFFF" : palette.accent} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.titleRow}>
          <Mic size={12} color={isMine ? palette.sentText : palette.accent} />
          <Text
            numberOfLines={1}
            style={[styles.fileName, { color: isMine ? palette.sentText : palette.receivedText }]}
          >
            Voice message
          </Text>
        </View>
        <Text style={[styles.fileMeta, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}>
          {errorMsg || (playing ? "Playing..." : "Tap to play")}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  audioWebWrap: {
    paddingVertical: 2,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 185,
  },
  fileIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  fileName: {
    fontSize: 13,
    fontWeight: "600",
  },
  fileMeta: {
    fontSize: 10.5,
    marginTop: 1,
  },
});
