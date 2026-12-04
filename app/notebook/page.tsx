import type { Metadata } from "next";
import { AureaShell } from "@/components/aurea-shell";
import { NotebookPage } from "@/components/notebook-page";

export const metadata: Metadata = { title: "Notebook" };

export default function Notebook() {
  return <AureaShell active="notebook"><NotebookPage /></AureaShell>;
}
