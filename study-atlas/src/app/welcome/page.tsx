import { redirect } from "next/navigation";
import { getCurrentAccountUser } from "@/lib/auth";
import { Welcome } from "./welcome";
import "./welcome.css";

export const metadata = { title: "Welcome", robots: { index: false, follow: false } };

export default async function WelcomePage() {
  const user = await getCurrentAccountUser();
  if (!user) redirect("/account");
  return <Welcome owner={user.id} initialName={user.name === user.email.split("@")[0] ? "" : user.name} />;
}
