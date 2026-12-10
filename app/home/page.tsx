import type { Metadata } from "next";
import { AureaShell } from "@/components/aurea-shell";
import { HomePage } from "@/components/home-page";

export const metadata: Metadata = { title: "Home" };

export default function Home() {
  return <AureaShell active="home"><HomePage /></AureaShell>;
}
