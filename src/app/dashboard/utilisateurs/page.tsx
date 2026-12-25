'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { getUsersList, toggleUserStatus, deleteUser } from '@/features/users/services/admin.service';
import type { AdminUserListItem } from '@/features/users/services/admin.service';
import { Search, Plus, Shield, User, Loader2, Power, Pencil, Trash2 } from 'lucide-react';
import { RowActions } from '@/components/ui/row-actions';
import CreateUserModal from '@/features/users/components/CreateUserModal';
import EditUserModal from '@/features/users/components/EditUserModal';
import { createClientBrowser } from '@/lib/supabase/client';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';

export default function UtilisateursPage() {
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [searchFilter, setSearchFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<AdminUserListItem | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await getUsersList();
    if (error) {
      setError(error);
    } else if (data) {
      setUsers(data);
    }
    
    const supabase = createClientBrowser();
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user?.id || null);
    
    setLoading(false);
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleStatus = async (userId: string, currentStatus: boolean) => {
    if (userId === currentUserId) return; // Un admin ne peut se desactiver
    const ok = await confirm({
      title: currentStatus ? 'Désactiver cet utilisateur ?' : 'Réactiver cet utilisateur ?',
      message: currentStatus
        ? 'Il ne pourra plus se connecter tant que son compte ne sera pas réactivé.'
        : 'Il pourra de nouveau se connecter.',
      confirmLabel: currentStatus ? 'Désactiver' : 'Réactiver',
      danger: currentStatus,
    });
    if (!ok) return;

    const { success, error: toggleError } = await toggleUserStatus(userId, currentStatus);
    if (success) {
      // Mettre à jour l'état local
      setUsers(users.map(u => u.id === userId ? { ...u, is_active: !currentStatus } : u));
      toast.success(currentStatus ? 'Utilisateur désactivé.' : 'Utilisateur réactivé.');
    } else {
      toast.error(toggleError || 'Opération impossible.');
    }
  };

  const handleDelete = async (userId: string) => {
    if (userId === currentUserId) return;
    const ok = await confirm({
      title: 'Supprimer définitivement cet utilisateur ?',
      message: 'Son compte sera supprimé et il ne pourra plus se connecter. Cette action est irréversible. L\'historique médical (rendez-vous, actes) est conservé.',
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;

    const { success, error: delError } = await deleteUser(userId);
    if (success) {
      setUsers(users.filter(u => u.id !== userId));
      toast.success('Utilisateur supprimé.');
    } else {
      toast.error(delError || 'Suppression impossible.');
    }
  };

  const openEditModal = (user: AdminUserListItem) => {
    setUserToEdit(user);
    setIsEditModalOpen(true);
  };

  const filteredUsers = useMemo(() => {
    if (!searchFilter.trim()) return users;
    const q = searchFilter.toLowerCase();
    return users.filter(u => 
      u.email.toLowerCase().includes(q) || 
      (u.nom && u.nom.toLowerCase().includes(q)) ||
      (u.prenom && u.prenom.toLowerCase().includes(q))
    );
  }, [users, searchFilter]);

  return (
    <>
      {/* Header */}
      <header className="h-14 sm:h-16 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between px-4 sm:px-8 sticky top-0 z-10">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 pl-10 lg:pl-0">Utilisateurs (Admin)</h2>
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Ajouter un utilisateur</span>
          <span className="sm:hidden">Ajouter</span>
        </button>
      </header>

      <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
        {/* Filtres */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <Search className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              className="block w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10"
              placeholder="Rechercher par nom ou email..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
          </div>
        </div>

        {/* Contenu */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : error ? (
            <div className="flex h-64 items-center justify-center p-6 text-center">
              <p className="text-rose-600 font-medium">{error}</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col h-64 items-center justify-center text-slate-500">
              <User className="h-12 w-12 mb-3 text-slate-300" />
              <p className="font-medium">Aucun utilisateur trouvé.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Utilisateur</th>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Rôle</th>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Statut</th>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Date d'inscription</th>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const fullName = u.prenom && u.nom ? `${u.prenom} ${u.nom}` : u.nom || 'Utilisateur inconnu';
                    const initiales = fullName.substring(0, 2).toUpperCase();
                    const isMe = u.id === currentUserId;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs">
                              {initiales}
                            </div>
                            <div>
                              <p className="font-medium text-slate-900 flex items-center gap-2">
                                {fullName}
                                {isMe && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] uppercase font-bold tracking-wider">Moi</span>}
                              </p>
                              <p className="text-slate-500 text-xs">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                            u.role === 'admin' 
                              ? 'bg-purple-50 text-purple-700 border-purple-200' 
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {u.role === 'admin' ? <Shield className="w-3 h-3" /> : <User className="w-3 h-3" />}
                            {u.role === 'admin' ? 'Admin' : u.role === 'dentiste' ? 'Dentiste' : 'Assistant'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {u.is_active ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Actif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Inactif
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-slate-500">
                          {new Date(u.created_at).toLocaleDateString('fr-FR', {
                            day: 'numeric', month: 'short', year: 'numeric'
                          })}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <RowActions
                            actions={[
                              { icon: Pencil, label: "Modifier l'utilisateur", onClick: () => openEditModal(u), disabled: isMe },
                              { icon: Power, label: u.is_active ? 'Désactiver' : 'Activer', onClick: () => handleToggleStatus(u.id, u.is_active), disabled: isMe },
                              { icon: Trash2, label: 'Supprimer définitivement', onClick: () => handleDelete(u.id), disabled: isMe, variant: 'destructive' },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <CreateUserModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          setIsModalOpen(false);
          fetchUsers();
        }}
      />

      <EditUserModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setUserToEdit(null);
        }}
        onSuccess={() => {
          setIsEditModalOpen(false);
          setUserToEdit(null);
          fetchUsers();
        }}
        user={userToEdit}
      />
    </>
  );
}
