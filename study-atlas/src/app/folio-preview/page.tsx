import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isFolioPreview } from "@/lib/folio-preview";
import { FolioSample } from "./sample";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Folio design preview",
  robots: { index: false, follow: false },
};

export default function FolioPreviewPage() {
  if (!isFolioPreview()) notFound();
  return <FolioSample />;
}
