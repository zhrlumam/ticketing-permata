"use client";

import { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/data-controls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ProfileAvatarEditor } from "@/components/profile/profile-avatar-editor";
import { ROLES } from "@/lib/rbac-constants";

const SELECT_CLASSES =
  "h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3.5 text-sm text-foreground outline-none transition hover:border-primary/35 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60";

function FormAlert({ message }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function PasswordInput({ id, value, onChange, disabled, placeholder }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="new-password"
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function buildFieldErrorMap(payload) {
  const map = {};
  if (Array.isArray(payload?.errors)) {
    for (const item of payload.errors) {
      if (item.field && !map[item.field]) {
        map[item.field] = item.message;
      }
    }
  }
  return map;
}

function SerpoRoleField({ checked, onChange, disabled }) {
  return (
    <FormField
      label="Role Tambahan"
      hint="SERPO hanya dapat dipasang pada pengguna dengan role utama TEKNISI sebagai label teknisi SERPO. Teknisi ber-SERPO dapat membuat tiket INSTALASI, TERMINASI, dan PEMELIHARAAN secara mandiri dan tiket langsung melekat ke pembuatnya."
    >
      <label
        className={`flex items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3 transition ${
          disabled
            ? "cursor-not-allowed opacity-70"
            : "cursor-pointer hover:border-primary/40"
        }`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          disabled={disabled}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-foreground">
            SERPO
          </span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
            Label teknisi SERPO: izinkan membuat Tiket Instalasi, Terminasi, dan
            Pemeliharaan secara mandiri.
          </span>
        </span>
      </label>
    </FormField>
  );
}

function CreateUserForm({
  assignableRoles,
  serpoRole,
  onOpenChange,
  onSuccess,
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState(assignableRoles[0]?.id || "");
  const [includeSerpo, setIncludeSerpo] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedRole =
    assignableRoles.find((role) => role.id === roleId) || null;
  const canAssignSerpo =
    selectedRole?.name === ROLES.TEKNISI && Boolean(serpoRole);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: phone || null,
          roleId,
          additionalRoleIds:
            canAssignSerpo && includeSerpo ? [serpoRole.id] : [],
          password,
          confirmPassword,
          isActive,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setFieldErrors(buildFieldErrorMap(payload));
        setFormError(payload.message || "Gagal menambahkan pengguna.");
        return;
      }

      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormAlert message={formError} />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          htmlFor="create-name"
          label="Nama Lengkap"
          required
          error={fieldErrors.name}
          className="sm:col-span-2"
        >
          <Input
            id="create-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            required
            placeholder="Contoh: Budi Santoso"
          />
        </FormField>

        <FormField
          htmlFor="create-email"
          label="Email"
          required
          error={fieldErrors.email}
        >
          <Input
            id="create-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            required
            placeholder="budi@permata.co.id"
          />
        </FormField>

        <FormField
          htmlFor="create-phone"
          label="Nomor Telepon"
          error={fieldErrors.phone}
        >
          <Input
            id="create-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={submitting}
            placeholder="081234567890"
          />
        </FormField>

        <FormField
          htmlFor="create-role"
          label="Role Akses"
          required
          error={fieldErrors.roleId}
        >
          <select
            id="create-role"
            value={roleId}
            onChange={(e) => {
              setRoleId(e.target.value);
              if (
                assignableRoles.find((role) => role.id === e.target.value)
                  ?.name !== ROLES.TEKNISI
              ) {
                setIncludeSerpo(false);
              }
            }}
            disabled={submitting}
            required
            className={SELECT_CLASSES}
          >
            {assignableRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </FormField>

        <FormField htmlFor="create-status" label="Status Akun">
          <select
            id="create-status"
            value={isActive ? "active" : "inactive"}
            onChange={(e) => setIsActive(e.target.value === "active")}
            disabled={submitting}
            className={SELECT_CLASSES}
          >
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </FormField>

        {canAssignSerpo ? (
          <div className="sm:col-span-2">
            <SerpoRoleField
              checked={includeSerpo}
              onChange={setIncludeSerpo}
              disabled={submitting}
            />
          </div>
        ) : null}

        <FormField
          htmlFor="create-password"
          label="Password"
          required
          error={fieldErrors.password}
        >
          <PasswordInput
            id="create-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            placeholder="Min. 8 karakter, huruf & angka"
          />
        </FormField>

        <FormField
          htmlFor="create-confirm-password"
          label="Konfirmasi Password"
          required
          error={fieldErrors.confirmPassword}
        >
          <PasswordInput
            id="create-confirm-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
            placeholder="Ulangi password"
          />
        </FormField>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Menyimpan...
            </>
          ) : (
            "Simpan Pengguna"
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateUserDialog({
  open,
  onOpenChange,
  roles,
  actorRoleName,
  onSuccess,
}) {
  const serpoRole = roles.find((r) => r.name === ROLES.SERPO) || null;
  const assignableRoles = roles.filter(
    (r) =>
      r.name !== ROLES.SERPO &&
      (actorRoleName === ROLES.SUPER_ADMIN || r.name !== ROLES.SUPER_ADMIN)
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-lg">
        <DialogHeader>
          <DialogTitle>Tambah Pengguna Baru</DialogTitle>
          <DialogDescription>
            Buat akun pengguna internal dan tentukan role aksesnya.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <CreateUserForm
            assignableRoles={assignableRoles}
            serpoRole={serpoRole}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditUserForm({
  user,
  assignableRoles,
  serpoRole,
  canEditEmail = false,
  onOpenChange,
  onSuccess,
  onAvatarChanged,
}) {
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || null);
  const [name, setName] = useState(user.name || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [roleId, setRoleId] = useState(user.roleId || user.role?.id || "");
  const [includeSerpo, setIncludeSerpo] = useState(() =>
    Boolean(
      user.additionalRoles?.some((role) => role?.name === ROLES.SERPO)
    )
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const selectedRole =
    assignableRoles.find((role) => role.id === roleId) || user.role || null;
  const canAssignSerpo =
    selectedRole?.name === ROLES.TEKNISI && Boolean(serpoRole);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: phone || null,
          roleId,
          additionalRoleIds:
            canAssignSerpo && includeSerpo ? [serpoRole.id] : [],
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setFieldErrors(buildFieldErrorMap(payload));
        setFormError(payload.message || "Gagal memperbarui data pengguna.");
        return;
      }

      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormAlert message={formError} />

      <div className="rounded-xl border border-border bg-muted/20 p-3.5">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Foto Profil
        </p>
        <ProfileAvatarEditor
          name={name || user.name}
          avatarUrl={avatarUrl}
          uploadUrl={`/api/users/${user.id}/avatar`}
          onChanged={(updated) => {
            setAvatarUrl(updated?.avatarUrl || null);
            onAvatarChanged?.(updated);
          }}
        />
      </div>

      <FormField
        htmlFor="edit-name"
        label="Nama Lengkap"
        required
        error={fieldErrors.name}
      >
        <Input
          id="edit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
          required
        />
      </FormField>

      <FormField
        htmlFor="edit-email"
        label="Email"
        required
        hint={
          canEditEmail
            ? undefined
            : "Hanya SUPER ADMIN yang dapat mengubah email pengguna."
        }
        error={fieldErrors.email}
      >
        <Input
          id="edit-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting || !canEditEmail}
          required
        />
      </FormField>

      <FormField
        htmlFor="edit-phone"
        label="Nomor Telepon"
        error={fieldErrors.phone}
      >
        <Input
          id="edit-phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={submitting}
          placeholder="Opsional"
        />
      </FormField>

      <FormField
        htmlFor="edit-role"
        label="Role Akses"
        required
        error={fieldErrors.roleId}
      >
        <select
          id="edit-role"
          value={roleId}
          onChange={(e) => {
            setRoleId(e.target.value);
            if (
              assignableRoles.find((role) => role.id === e.target.value)
                ?.name !== ROLES.TEKNISI
            ) {
              setIncludeSerpo(false);
            }
          }}
          disabled={submitting}
          required
          className={SELECT_CLASSES}
        >
          {assignableRoles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </FormField>

      {canAssignSerpo ? (
        <SerpoRoleField
          checked={includeSerpo}
          onChange={setIncludeSerpo}
          disabled={submitting}
        />
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Menyimpan...
            </>
          ) : (
            "Simpan Perubahan"
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditUserDialog({
  open,
  onOpenChange,
  user,
  roles,
  actorRoleName,
  onSuccess,
  onAvatarChanged,
}) {
  const serpoRole = roles.find((r) => r.name === ROLES.SERPO) || null;
  const assignableRoles = roles.filter(
    (r) =>
      r.name !== ROLES.SERPO &&
      (actorRoleName === ROLES.SUPER_ADMIN ||
        r.name !== ROLES.SUPER_ADMIN ||
        r.id === user?.roleId)
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Data Pengguna</DialogTitle>
          <DialogDescription>
            Perbarui foto profil, nama, nomor telepon, atau role pengguna.
            Email hanya dapat diubah oleh SUPER ADMIN.
          </DialogDescription>
        </DialogHeader>

        {open && user ? (
          <EditUserForm
            key={user.id}
            user={user}
            assignableRoles={assignableRoles}
            serpoRole={serpoRole}
            canEditEmail={actorRoleName === ROLES.SUPER_ADMIN}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
            onAvatarChanged={onAvatarChanged}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordForm({ user, onOpenChange, onSuccess }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch(`/api/users/${user.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          confirmPassword,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setFieldErrors(buildFieldErrorMap(payload));
        setFormError(payload.message || "Gagal mereset password pengguna.");
        return;
      }

      onOpenChange(false);
      onSuccess?.(payload.message);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormAlert message={formError} />

      <FormField
        htmlFor="reset-password"
        label="Password Baru"
        required
        error={fieldErrors.password}
      >
        <PasswordInput
          id="reset-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          placeholder="Min. 8 karakter, huruf & angka"
        />
      </FormField>

      <FormField
        htmlFor="reset-confirm-password"
        label="Konfirmasi Password Baru"
        required
        error={fieldErrors.confirmPassword}
      >
        <PasswordInput
          id="reset-confirm-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={submitting}
          placeholder="Ulangi password baru"
        />
      </FormField>

      <p className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        Password disimpan dalam bentuk hash terenkripsi (bcrypt) dan tidak
        pernah dikirim atau ditampilkan ke browser.
      </p>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Mereset...
            </>
          ) : (
            "Reset Password"
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ResetPasswordDialog({ open, onOpenChange, user, onSuccess }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <DialogTitle>Reset Password Pengguna</DialogTitle>
          <DialogDescription>
            Tetapkan password baru untuk{" "}
            <span className="font-semibold text-foreground">{user?.name}</span>{" "}
            ({user?.email}).
          </DialogDescription>
        </DialogHeader>

        {open && user ? (
          <ResetPasswordForm
            key={user.id}
            user={user}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ToggleUserStatusModal({ open, onOpenChange, user, onSuccess }) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const nextActive = !user.isActive;

  async function handleConfirm() {
    setFormError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/users/${user.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setFormError(payload.message || "Gagal mengubah status akun.");
        return;
      }

      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        nextActive ? "Aktifkan Akun Pengguna" : "Nonaktifkan Akun Pengguna"
      }
      description={
        nextActive
          ? `Akun ${user.name} (${user.email}) akan diaktifkan kembali sehingga dapat masuk ke sistem.`
          : `Akun ${user.name} (${user.email}) akan dinonaktifkan dan tidak dapat masuk ke sistem sampai diaktifkan kembali.`
      }
      confirmLabel={nextActive ? "Ya, Aktifkan" : "Ya, Nonaktifkan"}
      variant={nextActive ? "default" : "destructive"}
      loading={submitting}
      errorMessage={formError}
      onConfirm={handleConfirm}
    />
  );
}

export function ToggleUserStatusDialog({ open, onOpenChange, user, onSuccess }) {
  if (!open || !user) return null;

  return (
    <ToggleUserStatusModal
      key={`${user.id}-${String(user.isActive)}`}
      open={open}
      onOpenChange={onOpenChange}
      user={user}
      onSuccess={onSuccess}
    />
  );
}

function DeleteUserModal({ open, onOpenChange, user, onSuccess }) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  async function handleConfirm() {
    setFormError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setFormError(payload.message || "Gagal menghapus pengguna.");
        return;
      }

      onOpenChange(false);
      onSuccess?.(payload.data, payload.message);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Hapus Pengguna"
      description={`Pengguna ${user.name} (${user.email}) akan dihapus permanen dari sistem. Tindakan ini tidak dapat dibatalkan.`}
      confirmLabel="Ya, Hapus Permanen"
      variant="destructive"
      loading={submitting}
      errorMessage={formError}
      onConfirm={handleConfirm}
    >
      <p className="rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-xs leading-relaxed text-warning">
        Pengguna yang masih memiliki tiket, penugasan, atau riwayat lain tidak
        dapat dihapus permanen. Gunakan tombol Nonaktifkan untuk menonaktifkan
        akun tanpa menghapus riwayat.
      </p>
    </ConfirmDialog>
  );
}

export function DeleteUserDialog({ open, onOpenChange, user, onSuccess }) {
  if (!open || !user) return null;

  return (
    <DeleteUserModal
      key={user.id}
      open={open}
      onOpenChange={onOpenChange}
      user={user}
      onSuccess={onSuccess}
    />
  );
}

export function UserAvatarDialog({ open, onOpenChange, user, onSuccess }) {
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || null);

  if (!open || !user) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidth="max-w-md">
        <DialogHeader>
          <DialogTitle>Foto Profil Pengguna</DialogTitle>
          <DialogDescription>
            {user.name} · {user.email}
          </DialogDescription>
        </DialogHeader>

        <ProfileAvatarEditor
          name={user.name}
          avatarUrl={avatarUrl}
          uploadUrl={`/api/users/${user.id}/avatar`}
          onChanged={(updated) => {
            setAvatarUrl(updated?.avatarUrl || null);
            onSuccess?.(updated);
          }}
        />

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
