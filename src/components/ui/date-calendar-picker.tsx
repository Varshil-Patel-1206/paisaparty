"use client";

import { useState } from "react";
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
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DateCalendarPickerProps {
  value: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
  id?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function safeParseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parseISO(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

/**
 * Direct visual calendar picker with Today / Yesterday one-tap shortcuts.
 * Avoids typing YYYY-MM-DD or aiming for native browser calendar icons.
 */
export function DateCalendarPicker({
  value,
  onChange,
  id,
}: DateCalendarPickerProps) {
  const selectedDate = safeParseDate(value);
  const [browsedMonth, setBrowsedMonth] = useState<{
    forValue: string;
    month: Date;
  } | null>(null);

  const visibleMonth =
    browsedMonth && browsedMonth.forValue === value
      ? browsedMonth.month
      : startOfMonth(selectedDate);

  const today = new Date();
  const yesterday = subDays(today, 1);
  const todayStr = format(today, "yyyy-MM-dd");
  const yesterdayStr = format(yesterday, "yyyy-MM-dd");

  const monthStart = startOfMonth(visibleMonth);
  const monthEnd = endOfMonth(visibleMonth);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  function selectDate(date: Date) {
    setBrowsedMonth(null);
    onChange(format(date, "yyyy-MM-dd"));
  }

  return (
    <div
      id={id}
      className="rounded-2xl border border-[#2A3C2A] bg-[#0C130C] p-3.5"
    >
      {/* Selected Date Summary + Quick Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3F5F0]">
          <CalendarDays className="size-3.5 text-[#357D39]" aria-hidden="true" />
          <span>{format(selectedDate, "EEE, dd MMM yyyy")}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => selectDate(today)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              value === todayStr
                ? "border-[#357D39] bg-[#357D39] text-[#F7FAF4]"
                : "border-[#2C402C] bg-[#121B12] text-[#93A190] hover:text-[#F3F5F0]",
            )}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => selectDate(yesterday)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
              value === yesterdayStr
                ? "border-[#357D39] bg-[#357D39] text-[#F7FAF4]"
                : "border-[#2C402C] bg-[#121B12] text-[#93A190] hover:text-[#F3F5F0]",
            )}
          >
            Yesterday
          </button>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between border-t border-[#202E20] pt-2 pb-1.5">
        <button
          type="button"
          onClick={() =>
            setBrowsedMonth({
              forValue: value,
              month: subMonths(visibleMonth, 1),
            })
          }
          aria-label="Previous month"
          className="inline-flex size-7 items-center justify-center rounded-lg text-[#93A190] transition-colors hover:bg-[#1B281B] hover:text-[#F3F5F0] cursor-pointer"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <span className="text-xs font-semibold text-[#F3F5F0]">
          {format(visibleMonth, "MMMM yyyy")}
        </span>
        <button
          type="button"
          onClick={() =>
            setBrowsedMonth({
              forValue: value,
              month: addMonths(visibleMonth, 1),
            })
          }
          aria-label="Next month"
          className="inline-flex size-7 items-center justify-center rounded-lg text-[#93A190] transition-colors hover:bg-[#1B281B] hover:text-[#F3F5F0] cursor-pointer"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-1 text-[10px] font-semibold uppercase tracking-wider text-[#93A190]"
          >
            {day}
          </div>
        ))}

        {/* Day Cells */}
        {days.map((day) => {
          const isCurrentMonth = isSameMonth(day, visibleMonth);
          const isSelected = isSameDay(day, selectedDate);
          const isTodayCell = isSameDay(day, today);

          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => selectDate(day)}
              aria-label={format(day, "dd MMMM yyyy")}
              aria-pressed={isSelected}
              className={cn(
                "flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#357D39]",
                isSelected
                  ? "bg-[#357D39] font-bold text-[#F7FAF4] shadow-xs"
                  : isCurrentMonth
                    ? "text-[#F3F5F0] hover:bg-[#1B281B]"
                    : "text-[#93A190]/40 hover:bg-[#1C1512]",
                !isSelected &&
                  isTodayCell &&
                  "border border-[#85BB65]/60 text-[#85BB65] font-semibold",
              )}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}
