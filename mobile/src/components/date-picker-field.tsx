import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "../theme";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function safeParseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parseISO(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function DatePickerField({
  label = "Date",
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (nextDate: string) => void;
}) {
  const selected = safeParseDate(value);
  const [visibleMonth, setVisibleMonth] = useState<Date>(() =>
    startOfMonth(selected),
  );

  const today = new Date();
  const yesterday = subDays(today, 1);
  const todayStr = format(today, "yyyy-MM-dd");
  const yesterdayStr = format(yesterday, "yyyy-MM-dd");

  const monthStart = startOfMonth(visibleMonth);
  const monthEnd = endOfMonth(visibleMonth);
  const days = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 0 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 0 }),
  });

  function pickDate(d: Date) {
    setVisibleMonth(startOfMonth(d));
    onChange(format(d, "yyyy-MM-dd"));
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.box}>
        <View style={styles.topRow}>
          <View style={styles.dateBadge}>
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
            <Text style={styles.dateText}>
              {format(selected, "EEE, dd MMM yyyy")}
            </Text>
          </View>
          <View style={styles.quickRow}>
            <TouchableOpacity
              onPress={() => pickDate(today)}
              style={[
                styles.chip,
                value === todayStr ? styles.chipActive : null,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  value === todayStr ? styles.chipTextActive : null,
                ]}
              >
                Today
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => pickDate(yesterday)}
              style={[
                styles.chip,
                value === yesterdayStr ? styles.chipActive : null,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  value === yesterdayStr ? styles.chipTextActive : null,
                ]}
              >
                Yesterday
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.monthRow}>
          <TouchableOpacity
            onPress={() => setVisibleMonth((m) => subMonths(m, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>
            {format(visibleMonth, "MMMM yyyy")}
          </Text>
          <TouchableOpacity
            onPress={() => setVisibleMonth((m) => addMonths(m, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS.map((wd) => (
            <View key={wd} style={styles.cell}>
              <Text style={styles.weekday}>{wd}</Text>
            </View>
          ))}
          {days.map((d) => {
            const isSelected = isSameDay(d, selected);
            const inMonth = isSameMonth(d, visibleMonth);
            return (
              <TouchableOpacity
                key={d.toISOString()}
                onPress={() => pickDate(d)}
                style={[
                  styles.cell,
                  isSelected ? styles.selectedCell : null,
                ]}
              >
                <Text
                  style={[
                    styles.dayNum,
                    !inMonth ? { opacity: 0.3 } : null,
                    isSelected ? styles.selectedDayNum : null,
                  ]}
                >
                  {format(d, "d")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  box: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dateBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dateText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  quickRow: {
    flexDirection: "row",
    gap: 6,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
  chipTextActive: {
    color: colors.text,
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#1C281C",
    paddingTop: 8,
  },
  navBtn: {
    padding: 4,
  },
  monthTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: "14.28%",
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  selectedCell: {
    backgroundColor: colors.primary,
  },
  weekday: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
  },
  dayNum: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  selectedDayNum: {
    fontWeight: "800",
  },
});
