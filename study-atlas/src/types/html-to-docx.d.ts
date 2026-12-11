declare module "html-to-docx" {
  export default function htmlToDocx(
    html: string,
    headerHtml?: string,
    options?: Record<string, unknown>,
    footerHtml?: string,
  ): Promise<Buffer>;
}
