import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BrandMark } from "../src/components/ui";
import { colors } from "../src/theme";

export default function IndexGate() {
  return (
    <View style={styles.container}>
      <BrandMark />
      <ActivityIndicator
        size="small"
        color={colors.accent}
        style={{ marginTop: 20 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
});
