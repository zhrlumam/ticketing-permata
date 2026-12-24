-- Fee sales per tiket instalasi pada master Paket Internet + snapshot fee pada tiket.
-- Additive: menambah kolom baru, mengisi nilai awal sesuai jadwal lama, dan
-- mengisi snapshot tiket instalasi lama dari paketnya; tidak mengubah enum.

ALTER TABLE "ServicePackage"
    ADD COLUMN "salesFee" DECIMAL(14, 2) NOT NULL DEFAULT 0;

UPDATE "ServicePackage"
SET "salesFee" = CASE "speedMbps"
    WHEN 15 THEN 35000
    WHEN 25 THEN 50000
    WHEN 40 THEN 70000
    WHEN 50 THEN 75000
    WHEN 60 THEN 80000
    WHEN 100 THEN 120000
    WHEN 200 THEN 150000
    ELSE 0
END;

ALTER TABLE "Ticket"
    ADD COLUMN "salesFeeSnapshot" DECIMAL(14, 2);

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
