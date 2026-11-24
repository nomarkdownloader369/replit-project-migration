export interface CloudfamFile {
  id: number;
  filename: string;
  fileCode: string;
  fileSizeBytes: number | null;
  downloadCount: number | null;
  uploadedAt: string;
}

export interface CloudfamFilePage {
  files: CloudfamFile[];
  page: number;
  totalPages: number;
  total: number;
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function boundedInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function parseCloudfamFilePage(body: unknown, pageFallback = 1): CloudfamFilePage {
  const root = object(body);
  if (root?.["success"] !== true || !Array.isArray(root["data"])) throw new Error("CloudFam did not return a valid file list.");
  const files: CloudfamFile[] = [];
  for (const value of root["data"]) {
    const row = object(value);
    const id = boundedInteger(row?.["id"]);
    const filename = row?.["original_filename"];
    const fileCode = row?.["short_url_id"];
    if (id === null || typeof filename !== "string" || typeof fileCode !== "string" || row?.["status"] !== "active") continue;
    const safeName = filename.replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop()?.trim().slice(0, 200);
    if (!safeName || !/^[a-zA-Z0-9_-]{1,80}$/.test(fileCode)) continue;
    files.push({
      id,
      filename: safeName,
      fileCode,
      fileSizeBytes: boundedInteger(row?.["file_size_bytes"]),
      downloadCount: boundedInteger(row?.["download_count"]),
      uploadedAt: typeof row?.["uploaded_at"] === "string" ? row["uploaded_at"].slice(0, 40) : "",
    });
  }
  const pagination = object(root["pagination"]);
  return {
    files,
    page: boundedInteger(pagination?.["page"]) ?? pageFallback,
    totalPages: Math.max(1, boundedInteger(pagination?.["total_pages"]) ?? 1),
    total: boundedInteger(pagination?.["total"]) ?? files.length,
  };
}
