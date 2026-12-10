import {
  NEPALI_MONTHS_DEVANAGARI,
  getDaysInNepaliMonth,
  nepaliToJsDate,
  toNepaliDate,
} from "@/lib/nepaliCalendar";
import { useTheme } from "@/lib/ThemeContext";
import AntDesign from "@expo/vector-icons/AntDesign";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

const WEEKDAYS_SHORT = ["आइत", "सोम", "मंगल", "बुध", "बिहि", "शुक्र", "शनि"];

type Props = {
  visible: boolean;
  value?: Date | string | null;
  onClose: () => void;
  onSelect: (date: Date) => void;
  title?: string;
};

export default function NepaliDatePicker({
  visible,
  value,
  onClose,
  onSelect,
  title = "Select date (BS)",
}: Props) {
  const { palette } = useTheme();
  const initial = useMemo(() => toNepaliDate(value ?? new Date()), [value]);

  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [day, setDay] = useState(initial.day);

  useEffect(() => {
    if (!visible) return;
    const nd = toNepaliDate(value ?? new Date());
    setYear(nd.year);
    setMonth(nd.month);
    setDay(nd.day);
  }, [visible, value]);

  const daysInMonth = getDaysInNepaliMonth(year, month);
  const firstWeekday = toNepaliDate(
    nepaliToJsDate(year, month, 1),
  ).weekday;

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setMonth(m);
    setYear(y);
    setDay((d) => Math.min(d, getDaysInNepaliMonth(y, m)));
  };

  const confirm = () => {
    onSelect(nepaliToJsDate(year, month, day));
    onClose();
  };

  const dayCellWidth = `${100 / 7}%` as const;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: palette.overlay, justifyContent: "center" }}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            marginHorizontal: 20,
            backgroundColor: palette.surface,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: palette.border,
            padding: 16,
          }}
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text style={{ color: palette.text }} className="text-base font-bold">
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <AntDesign name="close" size={20} color={palette.subtext} />
            </Pressable>
          </View>

          <View className="flex-row items-center justify-between mb-3">
            <Pressable onPress={() => shiftMonth(-1)} hitSlop={8} className="p-2">
              <AntDesign name="left" size={18} color={palette.text} />
            </Pressable>
            <View className="items-center">
              <Text style={{ color: palette.text }} className="text-base font-semibold">
                {NEPALI_MONTHS_DEVANAGARI[month]} {year}
              </Text>
            </View>
            <Pressable onPress={() => shiftMonth(1)} hitSlop={8} className="p-2">
              <AntDesign name="right" size={18} color={palette.text} />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap mb-1">
            {WEEKDAYS_SHORT.map((w) => (
              <View key={w} style={{ width: dayCellWidth, alignItems: "center", paddingVertical: 4 }}>
                <Text style={{ color: palette.muted }} className="text-[11px]">
                  {w}
                </Text>
              </View>
            ))}
          </View>

          <View className="flex-row flex-wrap">
            {cells.map((d, index) => {
              if (d === null) {
                return <View key={`b-${index}`} style={{ width: dayCellWidth, height: 38 }} />;
              }
              const selected = d === day;
              return (
                <Pressable
                  key={`d-${d}`}
                  onPress={() => setDay(d)}
                  style={{
                    width: dayCellWidth,
                    height: 38,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: selected ? palette.primary : "transparent",
                    }}
                  >
                    <Text
                      style={{ color: selected ? palette.onPrimary : palette.text }}
                      className="text-sm"
                    >
                      {d}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row gap-3 mt-4">
            <Pressable
              onPress={onClose}
              style={{
                flex: 1,
                paddingVertical: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: palette.border,
                alignItems: "center",
              }}
            >
              <Text style={{ color: palette.subtext }} className="font-medium">
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={confirm}
              style={{
                flex: 1,
                paddingVertical: 12,
                borderRadius: 12,
                backgroundColor: palette.primary,
                alignItems: "center",
              }}
            >
              <Text style={{ color: palette.onPrimary }} className="font-semibold">
                Confirm
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
