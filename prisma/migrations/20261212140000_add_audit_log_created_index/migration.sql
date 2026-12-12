-- Index tanggal untuk daftar Audit Log (filter rentang waktu + urutan terbaru)
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
