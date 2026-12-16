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
  const [expanded, setExpanded] = useState(false);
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

  function pickDate(d: Date, closeCalendar = false) {
    setVisibleMonth(startOfMonth(d));
    onChange(format(d, "yyyy-MM-dd"));
    if (closeCalendar) {
      setExpanded(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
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
        <TouchableOpacity
          onPress={() => setExpanded((e) => !e)}
          style={[
            styles.chip,
            styles.calendarBtn,
            expanded ? styles.calendarBtnActive : null,
          ]}
        >
          <Ionicons
            name="calendar-outline"
            size={14}
            color={expanded ? colors.creamText : colors.accent}
          />
          <Text
            style={[
              styles.chipText,
              expanded
                ? { color: colors.creamText }
                : { color: colors.text },
            ]}
          >
            {format(selected, "dd MMM yyyy")}
          </Text>
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={14}
            color={expanded ? colors.creamText : colors.textMuted}
          />
        </TouchableOpacity>
      </View>

      {expanded && (
        <View style={styles.box}>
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
                  onPress={() => pickDate(d, true)}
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "700",
  },
  chipTextActive: {
    color: colors.creamText,
  },
  calendarBtn: {
    borderColor: colors.borderStrong,
  },
  calendarBtnActive: {
    backgroundColor: colors.cream,
    borderColor: colors.cream,
  },
  box: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSubtle,
    padding: 12,
    gap: 8,
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  monthTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: "14.28%",
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  selectedCell: {
    backgroundColor: colors.cream,
  },
  weekday: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  dayNum: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  selectedDayNum: {
    color: colors.creamText,
    fontWeight: "800",
  },
});
