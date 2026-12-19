import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  createNetworkFilesWithAudit,
  deleteNetworkFileWithAudit,
  listNetworkFiles,
  updateNetworkFileWithAudit,
} from "@/lib/network-file-service";

const RUN_ID = `PETA-${Date.now()}`;
const fileIds = [];

test.after(async () => {
  if (fileIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entity: "NetworkFile", entityId: { in: fileIds } },
    });
    await prisma.networkFile.deleteMany({ where: { id: { in: fileIds } } });
  }
  await prisma.$disconnect();
});

test("peta: tambah, list, edit nama, dan hapus", async () => {
  const user = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(user, "Butuh minimal satu user di database untuk pengujian.");
  const actor = { id: user.id, name: "Test Admin" };
  const meta = {};

  const [createdA, createdB] = await createNetworkFilesWithAudit({
    actor,
    files: [
      {
        label: `${RUN_ID} Peta A`,
        fileName: "peta-a.kml",
        mimeType: "application/vnd.google-earth.kml+xml",
        fileSize: 100,
        lines: [
          {
            name: "LINE A",
            coordinates: [
              [-7.1, 112.4],
              [-7.2, 112.5],
            ],
          },
        ],
        points: [],
        bounds: [
          [-7.2, 112.4],
          [-7.1, 112.5],
        ],
      },
      {
        label: `${RUN_ID} Peta B`,
        fileName: "peta-b.kml",
        mimeType: "application/vnd.google-earth.kml+xml",
        fileSize: 120,
        lines: [],
        points: [{ name: "ODP B", coordinates: [-7.12, 112.4] }],
        bounds: null,
      },
    ],
    meta,
  });
  fileIds.push(createdA.id, createdB.id);

  const listed = await listNetworkFiles();
  assert.ok(listed.some((f) => f.id === createdA.id && f.label === `${RUN_ID} Peta A`));
  assert.ok(listed.some((f) => f.id === createdB.id && f.label === `${RUN_ID} Peta B`));

  const newLabel = `${RUN_ID} Peta A (Edit)`;
  const renamed = await updateNetworkFileWithAudit({
    actor,
    fileId: createdA.id,
    data: { label: newLabel },
    meta,
  });
  assert.equal(renamed.label, newLabel);
  assert.equal(renamed.id, createdA.id);

  const afterRename = await listNetworkFiles();
  assert.equal(afterRename.find((f) => f.id === createdA.id)?.label, newLabel);

  await deleteNetworkFileWithAudit({ actor, fileId: createdB.id, meta });
  const afterDelete = await listNetworkFiles();
  assert.equal(afterDelete.some((f) => f.id === createdB.id), false);
  assert.equal(afterDelete.some((f) => f.id === createdA.id), true);
});
