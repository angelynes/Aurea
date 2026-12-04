import type { Metadata } from "next";
import { AureaShell } from "@/components/aurea-shell";
import { KitchenPlanner } from "@/components/kitchen-planner";

export const metadata: Metadata = { title: "Kitchen" };

export default function KitchenPage() {
  return <AureaShell active="kitchen"><KitchenPlanner /></AureaShell>;
}
