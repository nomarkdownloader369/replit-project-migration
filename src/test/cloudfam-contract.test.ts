import { describe, expect, it } from "vitest";
import { parseCloudfamFilePage } from "@/lib/cloudfam-contract";

describe("parseCloudfamFilePage", () => {
  it("keeps only active, well-formed provider records and preserves unknown counts", () => {
    const result = parseCloudfamFilePage({
      success: true,
      data: [
        { id: 8, original_filename: "../film.mp4", short_url_id: "aB_2", status: "active", file_size_bytes: 12, download_count: 3, uploaded_at: "2026-08-16 14:10:00", download_url: "https://cloudfam.io/aB_2" },
        { id: 9, original_filename: "trashed.mp4", short_url_id: "trash", status: "trash" },
        { id: 10, original_filename: "missing.mp4", short_url_id: "missing", status: "active", file_size_bytes: null, download_count: null },
        { id: 11, original_filename: "bad.mp4", short_url_id: "invalid code", status: "active" },
      ],
      pagination: { total: 4, page: 2, limit: 20, total_pages: 3 },
    });

    expect(result).toEqual({
      files: [
        { id: 8, filename: "film.mp4", fileCode: "aB_2", fileSizeBytes: 12, downloadCount: 3, uploadedAt: "2026-08-16 14:10:00" },
        { id: 10, filename: "missing.mp4", fileCode: "missing", fileSizeBytes: null, downloadCount: null, uploadedAt: "" },
      ],
      page: 2,
      totalPages: 3,
      total: 4,
    });
  });

  it("rejects an unrecognized API envelope", () => {
    expect(() => parseCloudfamFilePage({ files: [] })).toThrow("CloudFam did not return a valid file list.");
  });
});
