-- Sinkronkan ulang snapshot fee sales tiket instalasi dengan paket master terbaru.
-- Menangani tiket yang paketnya sudah dikoreksi tetapi snapshot fee masih nilai lama.

UPDATE "Ticket" AS t
SET "salesFeeSnapshot" = p."salesFee"
FROM "ServicePackage" AS p
WHERE t."packageId" = p."id"
  AND t."type" = 'INSTALASI'::"TicketType";

UPDATE "Ticket" AS t
SET "salesFeeSnapshot" = p."salesFee"
FROM "ServicePackage" AS p
WHERE t."packageId" IS NULL
  AND t."packageName" = p."name"
  AND t."type" = 'INSTALASI'::"TicketType";
