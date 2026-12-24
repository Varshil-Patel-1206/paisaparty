import React, { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { colors, radius } from "../theme";

export interface ScannedReceiptData {
  title: string;
  amountRupees: string;
  occurredAt: string;
  category: string;
  notes?: string;
}

const API_BASE = "https://paisaparty-gilt.vercel.app";

export function ReceiptScanButton({
  expenseCategories,
  onScanned,
}: {
  expenseCategories?: string[];
  onScanned: (data: ScannedReceiptData) => void;
}) {
  const [scanning, setScanning] = useState(false);

  async function pickAndScan(fromCamera: boolean) {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert(
        "Permission needed",
        fromCamera
          ? "Allow camera permission to scan receipts."
          : "Allow photo access to pick a bill screenshot.",
      );
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.65,
          base64: true,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.65,
          base64: true,
        });

    if (result.canceled || !result.assets[0]?.base64) return;
    const asset = result.assets[0];
    setScanning(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch(`${API_BASE}/api/ai/scan-receipt`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          imageBase64: asset.base64,
          mimeType: asset.mimeType === "image/png" ? "image/png" : "image/jpeg",
          expenseCategories,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        parsed?: ScannedReceiptData;
        error?: string;
      };
      if (!res.ok || !json.parsed) {
        Alert.alert(
          "Scan failed",
          json.error ?? "Could not read receipt. Try typing or speaking it.",
        );
        return;
      }
      onScanned(json.parsed);
    } catch {
      Alert.alert(
        "Offline or unreachable",
        "Could not reach the receipt scanner right now. Try entering manually.",
      );
    } finally {
      setScanning(false);
    }
  }

  return (
    <View style={styles.row}>
      <TouchableOpacity
        disabled={scanning}
        onPress={() => void pickAndScan(true)}
        style={styles.btn}
      >
        <Ionicons name="camera-outline" size={15} color={colors.accent} />
        <Text style={styles.text}>
          {scanning ? "Scanning..." : "Scan bill"}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        disabled={scanning}
        onPress={() => void pickAndScan(false)}
        style={styles.btn}
      >
        <Ionicons name="image-outline" size={15} color={colors.accent} />
        <Text style={styles.text}>Gallery</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  text: { color: colors.text, fontSize: 12, fontWeight: "700" },
});
