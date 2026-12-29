// Kompatibilitas endpoint lama: seluruh aktivitas pengerjaan kini memakai
// tabel generik TicketWorkActivity untuk semua jenis tiket.
export {
  saveTicketWorkActivity as saveTicketInstallationActivity,
  deleteTicketWorkActivity as deleteTicketInstallationActivity,
  getTicketWorkActivityFile as getTicketInstallationActivityFile,
  serializeTicketWorkActivity as serializeTicketInstallationActivity,
} from "@/lib/ticket-work-activity-service";
