import React, { useCallback, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { format, parseISO } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { BadgePill, Card, PrimaryButton } from "../src/components/ui";
import { supabase } from "../src/lib/supabase";
import { useAuth } from "../src/providers/auth-provider";
import { colors, spacing } from "../src/theme";
import type { AppNotification } from "../src/types/database";

export default function NotificationsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<AppNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      setRows([]);
      return;
    }
    setRows((data as AppNotification[] | null) ?? []);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications();
    }, [loadNotifications]),
  );

  async function markAllRead() {
    if (!user) return;
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    void loadNotifications();
  }

  const unreadCount = rows.filter((r) => !r.read_at).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        {unreadCount > 0 && (
          <PrimaryButton
            title={`Mark read (${unreadCount})`}
            variant="outline"
            onPress={() => void markAllRead()}
            style={{ minHeight: 34, paddingHorizontal: 12, paddingVertical: 6 }}
          />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadNotifications();
              setRefreshing(false);
            }}
            tintColor={colors.accent}
          />
        }
      >
        <View>
          <Text style={styles.eyebrow}>REAL-TIME ALERTS</Text>
          <Text style={styles.title}>Notifications</Text>
        </View>

        <Card style={{ gap: 10 }}>
          {rows.length === 0 ? (
            <Text style={styles.emptyText}>
              You&apos;re all caught up — no notifications yet.
            </Text>
          ) : (
            rows.map((n, idx) => (
              <TouchableOpacity
                key={n.id}
                activeOpacity={0.8}
                onPress={() => {
                  if (n.party_id) router.push(`/party/${n.party_id}`);
                }}
                style={[styles.item, idx > 0 ? styles.divider : null]}
              >
                <View style={styles.itemHead}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {n.title}
                  </Text>
                  {!n.read_at && <BadgePill label="New" tone="settled" />}
                </View>
                <Text style={styles.itemBody}>{n.body}</Text>
                <Text style={styles.itemTime}>
                  {format(parseISO(n.created_at), "dd MMM yyyy, HH:mm")}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.pageX,
    paddingTop: 10,
    paddingBottom: 6,
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  container: { paddingHorizontal: spacing.pageX, paddingBottom: 32, gap: 16 },
  eyebrow: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 2,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 16,
  },
  item: { gap: 4, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  itemHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  itemTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "700" },
  itemBody: { color: colors.textSecondary, fontSize: 12.5, lineHeight: 18 },
  itemTime: { color: colors.textMuted, fontSize: 11 },
});
