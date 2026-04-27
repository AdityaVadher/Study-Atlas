import "server-only";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PDFParse } from "pdf-parse";
import { createWorker } from "tesseract.js";

import { getUploadsDirectory } from "@/lib/db";

function extensionForFile(file: File) {
  const extension = path.extname(file.name);
  return extension || ".bin";
}

async function saveUploadedFile(file: File, buffer: Buffer) {
  const uploadDirectory = getUploadsDirectory();
  await mkdir(uploadDirectory, { recursive: true });

  const filePath = path.join(
    uploadDirectory,
    `${crypto.randomUUID()}${extensionForFile(file)}`,
  );

  await writeFile(filePath, buffer);
  return filePath;
}

async function ocrImages(images: string[]) {
  const worker = await createWorker("eng");

  try {
    const pages: string[] = [];

    for (const image of images) {
      const result = await worker.recognize(image);
      pages.push(result.data.text);
    }

    return pages.join("\n\n");
  } finally {
    await worker.terminate();
  }
}

async function extractPdfText(buffer: Buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });

  try {
    const textResult = await parser.getText({ pageJoiner: "\n\n" });
    const extracted = textResult.text.trim();

    if (extracted.split(/\s+/).filter(Boolean).length >= 100) {
      return extracted;
    }

    const screenshots = await parser.getScreenshot({
      first: 8,
      desiredWidth: 1400,
      imageBuffer: false,
      imageDataUrl: true,
    });

    return (await ocrImages(screenshots.pages.map((page) => page.dataUrl))).trim();
  } finally {
    await parser.destroy();
  }
}

async function extractTextFromFile(file: File, buffer: Buffer, filePath: string) {
  const mimeType = file.type.toLowerCase();

  if (mimeType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    return extractPdfText(buffer);
  }

  if (mimeType.startsWith("image/")) {
    return ocrImages([filePath]);
  }

  if (
    mimeType.startsWith("text/") ||
    /\.(md|markdown|txt|csv)$/i.test(file.name)
  ) {
    return buffer.toString("utf8");
  }

  throw new Error(
    "Upload a PDF, image, text, markdown, or paste the content manually.",
  );
}

export async function extractTextFromSubmission(input: {
  file: File | null;
  pastedText: string;
}) {
  const pastedText = input.pastedText.trim();

  if (!input.file) {
    if (!pastedText) {
      throw new Error("Add a file or paste some text so I have material to analyze.");
    }

    return {
      content: pastedText,
      fileName: null,
      mimeType: null,
      filePath: null,
    };
  }

  const buffer = Buffer.from(await input.file.arrayBuffer());
  const filePath = await saveUploadedFile(input.file, buffer);
  const extractedText = await extractTextFromFile(input.file, buffer, filePath);

  return {
    content: [extractedText.trim(), pastedText].filter(Boolean).join("\n\n"),
    fileName: input.file.name,
    mimeType: input.file.type || null,
    filePath,
  };
}
