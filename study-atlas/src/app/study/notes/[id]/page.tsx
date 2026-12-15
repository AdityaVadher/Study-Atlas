import { DocumentView, type DocumentPageProps } from "@/components/document-view";

export default function NotePage(props: DocumentPageProps) {
  return <DocumentView {...props} workspace />;
}
