export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://studyatlas.online";

export function absoluteUrl(path = "/") {
  return new URL(path, siteUrl).toString();
}
