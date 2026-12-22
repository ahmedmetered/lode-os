"use client";
import { Print } from "@/components/icons";

export default function PrintButton({ label }: { label: string }) {
  return <button type="button" className="btn btn-small no-print" onClick={() => window.print()}><Print /> {label}</button>;
}
