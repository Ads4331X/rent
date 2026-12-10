import Header from "@/components/layout/Header";
import { Colors } from "@/constants/theme";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import AddNewFloorBtn from "./AddNewFloorBtn";
import FloorOverview from "./FloorsOverview";
import InfoCard from "./InfoCard";
import PropertyFloors from "./PropertyFloors";

export default function Floors() {
  const [refresh, setRefresh] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setRefresh((r) => r + 1);
    }, []),
  );

  return (
    <SafeAreaView
      className="w-full h-full"
      style={{ backgroundColor: Colors.background }}
    >
      <Header />
      <FloorOverview refresh={refresh} />
      <PropertyFloors />
      <InfoCard refresh={refresh} />
      <AddNewFloorBtn onFloorAdded={() => setRefresh((r) => r + 1)} />
    </SafeAreaView>
  );
}
