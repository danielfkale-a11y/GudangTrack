import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Loader2, Pencil, PenLine, ShieldCheck, Trash2, UserPlus, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { ROLE_DESC, ROLE_LABEL } from "@/lib/format";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";

const ROLE_META = {
  admin: { icon: ShieldCheck, badge: "bg-slate-900 text-white" },
  staf: { icon: PenLine, badge: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" },
  pimpinan: { icon: Eye, badge: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
};

function UserFormModal({ open, onClose, user, onSaved }) {
  const isEdit = Boolean(user);
  const [form, setForm] = useState({ nama: "", email: "", password: "", peran: "staf", aktif: true });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (user) {
      setForm({
        nama: user.nama || "",
        email: user.email || "",
        password: "",
        peran: user.peran || "staf",
        aktif: user.aktif !== false,
      });
    } else {
      setForm({ nama: "", email: "", password: "", peran: "staf", aktif: true });
    }
  }, [open, user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isEdit) {
        const body = { nama: form.nama.trim(), peran: form.peran, aktif: form.aktif };
        if (form.password) body.password = form.password;
        await api.put("/users/" + user.id, body);
        toast.success("Data pengguna diperbarui");
      } else {
        await api.post("/users", {
          nama: form.nama.trim(),
          email: form.email.trim(),
          password: form.password,
          peran: form.peran,
        });
        toast.success("Pengguna baru ditambahkan");
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Pengguna" : "Tambah Pengguna Baru"}
      subtitle="Atur peran dan akses akun GudangTrack"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">Nama Lengkap *</span>
          <input
            type="text"
            required
            className="ui-input"
            value={form.nama}
            onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">Email *</span>
          <input
            type="email"
            required
            disabled={isEdit}
            className="ui-input disabled:bg-slate-50"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">
            {isEdit ? "Password Baru (opsional)" : "Password *"}
          </span>
          <input
            type="password"
            required={!isEdit}
            minLength={6}
            className="ui-input"
            placeholder="Minimal 6 karakter"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">Peran *</span>
          <select
            className="ui-input"
            value={form.peran}
            onChange={(e) => setForm((f) => ({ ...f, peran: e.target.value }))}
          >
            {["staf", "pimpinan", "admin"].map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r] + " — " + ROLE_DESC[r]}
              </option>
            ))}
          </select>
        </label>

        {isEdit && (
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.aktif}
              onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300"
            />
            Akun aktif (dapat login ke sistem)
          </label>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button type="button" onClick={onClose} disabled={saving} className="ui-btn-secondary">
            Batal
          </button>
          <button type="submit" disabled={saving} className="ui-btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Simpan" : "Tambah User"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [formState, setFormState] = useState({ open: false, user: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get("/users")).data,
    staleTime: 60_000,
  });

  const counts = users.reduce((acc, u) => ({ ...acc, [u.peran]: (acc[u.peran] || 0) + 1 }), {});

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete("/users/" + deleteTarget.id);
      toast.success("User " + deleteTarget.email + " dihapus");
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-slate-900 sm:text-2xl">Kelola Pengguna</h1>
          <p className="text-xs text-slate-500 sm:text-sm">Atur akun Admin, Staf Gudang, dan Pimpinan</p>
        </div>
        <button
          type="button"
          onClick={() => setFormState({ open: true, user: null })}
          className="ui-btn-primary h-10 px-4 text-xs sm:text-sm"
        >
          <UserPlus className="h-4 w-4" />
          Tambah Pengguna
        </button>
      </div>

      {/* Role Summary Grid 3 Columns */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {["admin", "staf", "pimpinan"].map((role) => {
          const meta = ROLE_META[role];
          const Icon = meta.icon;
          return (
            <div key={role} className="ui-card p-3.5 sm:p-4">
              <div className="flex items-center justify-between">
                <span className={"inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold " + meta.badge}>
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{ROLE_LABEL[role]}</span>
                  <span className="sm:hidden">{ROLE_LABEL[role].split(" ")[0]}</span>
                </span>
                <span className="font-heading text-xl font-bold text-slate-900 sm:text-2xl">{counts[role] || 0}</span>
              </div>
              <p className="mt-2 hidden text-xs text-slate-500 sm:block">{ROLE_DESC[role]}</p>
            </div>
          );
        })}
      </div>

      <div className="ui-card overflow-hidden">
        {isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
            <UsersIcon className="h-7 w-7" />
            <span className="text-xs">Belum ada pengguna terdaftar</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nama &amp; Email</th>
                  <th className="px-3 py-3">Peran</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const meta = ROLE_META[u.peran] || ROLE_META.pimpinan;
                  const Icon = meta.icon;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{u.nama}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span className={"inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold " + meta.badge}>
                          <Icon className="h-3 w-3" />
                          {ROLE_LABEL[u.peran] || u.peran}
                        </span>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={
                            "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                            (u.aktif !== false ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")
                          }
                        >
                          {u.aktif !== false ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => setFormState({ open: true, user: u })}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit User"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {u.id !== me?.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Hapus User"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <UserFormModal
        open={formState.open}
        onClose={() => setFormState({ open: false, user: null })}
        user={formState.user}
        onSaved={() => qc.invalidateQueries({ queryKey: ["users"] })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Pengguna"
        message={deleteTarget ? "Yakin menghapus akun " + deleteTarget.email + "?" : ""}
      />
    </div>
  );
}
