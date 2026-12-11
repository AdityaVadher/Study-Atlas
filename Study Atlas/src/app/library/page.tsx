import { redirect } from "next/navigation";

export default function LibraryRedirect({
  searchParams,
}: {
  searchParams?: { search?: string };
}) {
  const query = searchParams?.search ? `?search=${encodeURIComponent(searchParams.search)}` : "";
  redirect(`/study/files${query}`);
}
