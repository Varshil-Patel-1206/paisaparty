"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff, Square } from "lucide-react";
import { cn } from "@/lib/utils";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface VoiceMicButtonProps {
  fieldLabel: string;
  onTranscript: (text: string) => void;
  onError?: (message: string | null) => void;
  className?: string;
}

const emptySubscribe = () => () => {};

function useSpeechSupported(): boolean | null {
  return useSyncExternalStore(
    emptySubscribe,
    () => Boolean(getSpeechRecognitionConstructor()),
    () => null,
  );
}

/**
 * Browser Web Speech API microphone button that converts spoken input into text.
 */
export function VoiceMicButton({
  fieldLabel,
  onTranscript,
  onError,
  className,
}: VoiceMicButtonProps) {
  const supported = useSpeechSupported();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  async function toggleListening() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      onError?.("Voice input requires Chrome, Edge, or Safari.");
      return;
    }

    onError?.(null);

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
      } catch {
        onError?.("Microphone permission denied. Allow mic access in your browser.");
        return;
      }
    }

    try {
      const recognition = new Recognition();
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result?.isFinal && result[0]?.transcript) {
            parts.push(result[0].transcript.trim());
          }
        }
        const spoken = parts.join(" ").trim();
        if (spoken) {
          onTranscript(spoken);
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          onError?.("Microphone permission denied. Allow mic access in your browser.");
        } else if (event.error === "no-speech") {
          onError?.("Didn't catch any speech. Tap the mic and try again.");
        } else if (event.error !== "aborted") {
          onError?.(`Voice input error (${event.error}).`);
        }
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      onError?.("Could not start microphone right now.");
    }
  }

  // Wait until client mount so SSR and client HTML match cleanly.
  if (supported === false) {
    return (
      <button
        type="button"
        disabled
        title="Voice input not supported in this browser"
        aria-label={`Voice input not supported for ${fieldLabel}`}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground/40",
          className,
        )}
      >
        <MicOff className="size-4" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleListening}
      disabled={supported === null}
      title={
        listening
          ? `Stop voice input for ${fieldLabel}`
          : `Speak ${fieldLabel}`
      }
      aria-label={
        listening
          ? `Stop voice input for ${fieldLabel}`
          : `Speak ${fieldLabel}`
      }
      aria-pressed={listening}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]/60",
        listening
          ? "animate-pulse bg-[#31151B] text-[#FB7185]"
          : "text-[#93A190] hover:bg-[#182518] hover:text-[#85BB65]",
        className,
      )}
    >
      {listening ? (
        <Square className="size-3.5 fill-current" aria-hidden="true" />
      ) : (
        <Mic className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
