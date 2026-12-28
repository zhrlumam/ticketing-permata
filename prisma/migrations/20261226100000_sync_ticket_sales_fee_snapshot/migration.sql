-- Sinkronkan snapshot fee sales tiket instalasi dengan nilai fee master paket terbaru.
-- Perubahan fee pada master Paket Internet kini juga memperbarui snapshot tiket terkait.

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
