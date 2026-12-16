import React, { useId, useState } from "react";
import { Alert, Linking, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { colors, radius } from "../theme";

// Ensures only the VoiceMicButton that started the current session handles events.
let activeVoiceOwnerId: string | null = null;

export function VoiceMicButton({
  fieldLabel,
  onTranscript,
  onError,
  size = "md",
}: {
  fieldLabel: string;
  onTranscript: (text: string) => void;
  onError?: (message: string | null) => void;
  size?: "sm" | "md";
}) {
  const ownerId = useId();
  const [listening, setListening] = useState(false);

  useSpeechRecognitionEvent("result", (event) => {
    if (activeVoiceOwnerId !== ownerId) return;
    const text = event.results?.[0]?.transcript?.trim() ?? "";
    if (event.isFinal && text) {
      onTranscript(text);
    }
  });

  useSpeechRecognitionEvent("error", (event) => {
    if (activeVoiceOwnerId !== ownerId) return;
    activeVoiceOwnerId = null;
    setListening(false);
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      onError?.("Microphone permission is required for voice input.");
    } else if (event.error === "no-speech" || event.error === "speech-timeout") {
      onError?.("Didn't catch any speech. Tap the mic and speak clearly.");
    } else if (event.error !== "aborted") {
      onError?.(event.message || `Voice input failed (${event.error}).`);
    }
  });

  useSpeechRecognitionEvent("end", () => {
    if (activeVoiceOwnerId !== ownerId) return;
    activeVoiceOwnerId = null;
    setListening(false);
  });

  async function handlePress() {
    onError?.(null);

    if (listening && activeVoiceOwnerId === ownerId) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        activeVoiceOwnerId = null;
        setListening(false);
      }
      return;
    }

    try {
      const currentPerm =
        await ExpoSpeechRecognitionModule.getPermissionsAsync();

      if (!currentPerm.granted) {
        const requested =
          await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!requested.granted) {
          if (!requested.canAskAgain) {
            Alert.alert(
              "Microphone Permission Needed",
              `Enable Microphone access in Android Settings to dictate ${fieldLabel.toLowerCase()}.`,
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Open Settings",
                  onPress: () => void Linking.openSettings(),
                },
              ],
            );
          } else {
            onError?.("Microphone permission denied. Allow mic access to speak.");
          }
          return;
        }
      }

      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        onError?.(
          "Speech recognition service is unavailable on this device. Install or enable Google Speech Services.",
        );
        return;
      }

      if (activeVoiceOwnerId && activeVoiceOwnerId !== ownerId) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // Ignore stale abort errors
        }
      }

      activeVoiceOwnerId = ownerId;
      setListening(true);

      ExpoSpeechRecognitionModule.start({
        lang: "en-IN",
        interimResults: false,
        continuous: false,
        addsPunctuation: true,
        contextualStrings: ["PaisaParty", "rupees", "UPI", "hostel", "dinner"],
      });
    } catch (e) {
      activeVoiceOwnerId = null;
      setListening(false);
      onError?.(
        e instanceof Error ? e.message : "Could not start voice recognition.",
      );
    }
  }

  const dim = size === "sm" ? 36 : 42;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      accessibilityLabel={`Voice input for ${fieldLabel}`}
      onPress={() => void handlePress()}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={[
        styles.btn,
        { width: dim, height: dim, borderRadius: dim / 2 },
        listening ? styles.btnListening : null,
      ]}
    >
      <Ionicons
        name={listening ? "stop" : "mic-outline"}
        size={size === "sm" ? 17 : 19}
        color={listening ? "#FDA4AF" : colors.accent}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.pill,
  },
  btnListening: {
    backgroundColor: colors.expenseBg,
    borderColor: "rgba(251, 113, 133, 0.5)",
  },
});
