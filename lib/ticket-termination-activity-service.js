// Kompatibilitas endpoint lama: seluruh aktivitas pengerjaan kini memakai
// tabel generik TicketWorkActivity untuk semua jenis tiket.
export {
  saveTicketWorkActivity as saveTicketTerminationActivity,
  deleteTicketWorkActivity as deleteTicketTerminationActivity,
  getTicketWorkActivityFile as getTicketTerminationActivityFile,
  serializeTicketWorkActivity as serializeTicketTerminationActivity,
} from "@/lib/ticket-work-activity-service";
