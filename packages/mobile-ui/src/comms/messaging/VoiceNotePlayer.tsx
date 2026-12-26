import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, Pause, Play } from "lucide-react-native";
import type { MessagingPalette } from "./theme";

interface ExpoAudioPlayerLike {
  play: () => void;
  pause: () => void;
  remove?: () => void;
  playing?: boolean;
  currentTime?: number;
  duration?: number;
  addListener?: (
    event: string,
    cb: (status: { playing?: boolean; didJustFinish?: boolean }) => void,
  ) => { remove: () => void };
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
  const [webBlobUrl, setWebBlobUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const playerRef = useRef<ExpoAudioPlayerLike | null>(null);
  const subRef = useRef<{ remove: () => void } | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || !url) return;
    let active = true;
    let createdObjUrl: string | null = null;
    if (!authToken) {
      setWebBlobUrl(url);
      return;
    }
    void fetch(url, { headers: { Authorization: `Bearer ${authToken}` } })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (blob) {
          createdObjUrl = URL.createObjectURL(blob);
          setWebBlobUrl(createdObjUrl);
        } else {
          setWebBlobUrl(url);
        }
      })
      .catch(() => {
        if (active) setWebBlobUrl(url);
      });
    return () => {
      active = false;
      if (createdObjUrl) URL.revokeObjectURL(createdObjUrl);
    };
  }, [authToken, url]);

  useEffect(() => {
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
    };
  }, []);

  if (Platform.OS === "web") {
    return (
      <View style={styles.audioWebWrap}>
        {webBlobUrl ? (
          React.createElement("audio", {
            controls: true,
            preload: "metadata",
            src: webBlobUrl,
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
      </View>
    );
  }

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
        playerRef.current.play();
        setPlaying(true);
        return;
      } catch {
        // Recreate below
      }
    }

    setLoading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const expoAudio = require("expo-audio") as {
        setAudioModeAsync?: (mode: {
          allowsRecording?: boolean;
          playsInSilentMode?: boolean;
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
      });
      const player = expoAudio.createAudioPlayer({
        uri: url,
        ...(authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : {}),
      });
      playerRef.current = player;
      if (typeof player.addListener === "function") {
        subRef.current = player.addListener("playbackStatusUpdate", (status) => {
          if (status.didJustFinish) {
            setPlaying(false);
          } else if (typeof status.playing === "boolean") {
            setPlaying(status.playing);
          }
        });
      }
      player.play();
      setPlaying(true);
    } catch {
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
