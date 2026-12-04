import type { Metadata } from "next";
import { AureaShell } from "@/components/aurea-shell";
import { LifePage } from "@/components/life-page";

export const metadata: Metadata = { title: "Life" };

export default function Life() {
  return <AureaShell active="life"><LifePage /></AureaShell>;
}
