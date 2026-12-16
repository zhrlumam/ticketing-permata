import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/service-error";
import { buildDocumentKml } from "@/lib/network-map/geo";

function serializeFile(file) {
  const lines = Array.isArray(file.lines) ? file.lines : [];
  const points = Array.isArray(file.points) ? file.points : [];
  return {
    id: file.id,
    label: file.label,
    fileName: file.fileName,
    mimeType: file.mimeType,
    fileSize: file.fileSize,
    lines,
    points,
    bounds: file.bounds || null,
    lineCount: lines.length,
    pointCount: points.length,
    isActive: file.isActive,
    uploadedByName: file.uploadedBy?.name || null,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
  };
}

const FILE_INCLUDE = {
  uploadedBy: { select: { name: true } },
};

export async function listNetworkFiles() {
  const files = await prisma.networkFile.findMany({
    where: { isActive: true },
    orderBy: [{ createdAt: "desc" }],
    include: FILE_INCLUDE,
  });
  return files.map(serializeFile);
}

export async function createNetworkFilesWithAudit({ actor, files, meta }) {
  const created = await prisma.$transaction(async (tx) => {
    const records = [];
    for (const file of files) {
      const record = await tx.networkFile.create({
        data: {
          label: file.label,
          fileName: file.fileName,
          mimeType: file.mimeType || null,
          fileSize: file.fileSize,
          lines: file.lines,
          points: file.points,
          bounds: file.bounds || null,
          uploadedById: actor.id,
        },
        include: FILE_INCLUDE,
      });
      records.push(record);

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "NETWORK_FILE_UPLOADED",
        entity: "NetworkFile",
        entityId: record.id,
        newData: {
          label: record.label,
          fileName: record.fileName,
          lineCount: file.lines.length,
          pointCount: file.points.length,
          fileSize: file.fileSize,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });
    }
    return records;
  });

  return created.map(serializeFile);
}

export async function updateNetworkFileWithAudit({ actor, fileId, data, meta }) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.networkFile.findUnique({ where: { id: fileId } });
    if (!existing) {
      throw new ServiceError(404, "File jalur tidak ditemukan.");
    }

    const record = await tx.networkFile.update({
      where: { id: fileId },
      data: {
        ...(data.label !== undefined ? { label: data.label } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
      include: FILE_INCLUDE,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_FILE_UPDATED",
      entity: "NetworkFile",
      entityId: record.id,
      oldData: { label: existing.label, isActive: existing.isActive },
      newData: { label: record.label, isActive: record.isActive },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return record;
  });

  return serializeFile(updated);
}

export async function deleteNetworkFileWithAudit({ actor, fileId, meta }) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.networkFile.findUnique({ where: { id: fileId } });
    if (!existing) {
      throw new ServiceError(404, "File jalur tidak ditemukan.");
    }

    await tx.networkFile.delete({ where: { id: fileId } });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "NETWORK_FILE_DELETED",
      entity: "NetworkFile",
      entityId: existing.id,
      oldData: { label: existing.label, fileName: existing.fileName },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });
  });

  return { id: fileId };
}

/** Unduh ulang isi file sebagai KML (dibangun dari hasil parsing). */
export async function getNetworkFileKml(fileId) {
  const file = await prisma.networkFile.findUnique({ where: { id: fileId } });
  if (!file) {
    throw new ServiceError(404, "File jalur tidak ditemukan.");
  }
  return {
    label: file.label,
    fileName: file.fileName.replace(/\.(kmz|kml)$/i, "") + ".kml",
    kml: buildDocumentKml({
      name: file.label,
      lines: Array.isArray(file.lines) ? file.lines : [],
      points: Array.isArray(file.points) ? file.points : [],
    }),
  };
}
