const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function validateAcademicFile(file: File, maxBytes = 25 * 1024 * 1024) {
  if (!allowedTypes.has(file.type)) {
    throw new Error("Choose a PDF, JPG, or PNG file.");
  }
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error("File must be non-empty and no larger than 25 MB.");
  }

  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPdf = file.type === "application/pdf" &&
    signature[0] === 0x25 && signature[1] === 0x50 && signature[2] === 0x44 &&
    signature[3] === 0x46 && signature[4] === 0x2d;
  const isJpeg = file.type === "image/jpeg" &&
    signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
  const isPng = file.type === "image/png" &&
    signature[0] === 0x89 && signature[1] === 0x50 && signature[2] === 0x4e &&
    signature[3] === 0x47 && signature[4] === 0x0d && signature[5] === 0x0a &&
    signature[6] === 0x1a && signature[7] === 0x0a;

  if (!isPdf && !isJpeg && !isPng) {
    throw new Error("File content does not match the selected PDF, JPG, or PNG type.");
  }
}

export function safeStorageName(filename: string) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "upload";
}
