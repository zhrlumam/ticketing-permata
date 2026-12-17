import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import {
  createNetworkFilesWithAudit,
  listNetworkFiles,
} from "@/lib/network-file-service";
import {
  MAX_NETWORK_FILE_BYTES,
  MAX_NETWORK_FILES_PER_UPLOAD,
  isSupportedNetworkFile,
  parseNetworkFileBuffer,
} from "@/lib/network-map/kml-parser";
import {
  authorizeNetworkMapManageApi,
  authorizeNetworkMapViewApi,
} from "@/lib/permissions";

export async function GET() {
  const { error } = await authorizeNetworkMapViewApi();
  if (error) return error;

  try {
    const files = await listNetworkFiles();
    return NextResponse.json({ success: true, data: files });
  } catch (err) {
    return handleApiError(err, "Gagal memuat file jalur.");
  }
}

function defaultLabel(fileName, documentName) {
  const base = (documentName || fileName || "Jalur jaringan")
    .replace(/\.[^.]+$/, "")
    .trim();
  return base.slice(0, 150) || "Jalur jaringan";
}

/**
 * Upload banyak file .kml/.kmz sekaligus (field form-data: "files").
 * File yang gagal diparsing dilaporkan per file, file lain tetap tersimpan.
 */
export async function POST(request) {
  const { user: actor, error } = await authorizeNetworkMapManageApi();
  if (error) return error;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: "Body request bukan form upload yang valid." },
      { status: 400 }
    );
  }

  const uploads = formData
    .getAll("files")
    .filter((f) => f && typeof f.arrayBuffer === "function");

  if (uploads.length === 0) {
    return NextResponse.json(
      { success: false, message: "Belum ada file yang dipilih." },
      { status: 400 }
    );
  }
  if (uploads.length > MAX_NETWORK_FILES_PER_UPLOAD) {
    return NextResponse.json(
      {
        success: false,
        message: `Maksimal ${MAX_NETWORK_FILES_PER_UPLOAD} file per sekali upload.`,
      },
      { status: 400 }
    );
  }

  const errors = [];
  const parsedFiles = [];

  for (const upload of uploads) {
    const fileName = upload.name || "tanpa-nama.kml";
    try {
      if (!isSupportedNetworkFile(fileName, upload.type)) {
        throw new Error("Format file harus .kml atau .kmz.");
      }
      if (upload.size === 0) {
        throw new Error("File kosong.");
      }
      if (upload.size > MAX_NETWORK_FILE_BYTES) {
        throw new Error(
          `Ukuran file ${Math.round(upload.size / 1024)} KB melebihi batas ${Math.round(MAX_NETWORK_FILE_BYTES / 1024 / 1024)} MB.`
        );
      }

      const buffer = Buffer.from(await upload.arrayBuffer());
      const parsed = parseNetworkFileBuffer(buffer, fileName);

      if (parsed.lines.length === 0 && parsed.points.length === 0) {
        throw new Error("Tidak ada jalur/titik yang ditemukan di dalam file.");
      }

      parsedFiles.push({
        label: defaultLabel(fileName, parsed.documentName),
        fileName,
        mimeType: upload.type || null,
        fileSize: upload.size,
        lines: parsed.lines,
        points: parsed.points,
        bounds: parsed.bounds,
      });
    } catch (err) {
      errors.push({ fileName, message: err.message || "File gagal dibaca." });
    }
  }

  if (parsedFiles.length === 0) {
    return NextResponse.json(
      {
        success: false,
        message: errors[0]?.message || "Semua file gagal dibaca.",
        errors,
      },
      { status: 400 }
    );
  }

  try {
    const created = await createNetworkFilesWithAudit({
      actor,
      files: parsedFiles,
      meta: getRequestMeta(request),
    });
    return NextResponse.json(
      {
        success: true,
        message: `${created.length} file jalur berhasil diupload.`,
        data: created,
        errors,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan file jalur.");
  }
}
