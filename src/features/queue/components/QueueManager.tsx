'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, Plus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';

import { queueService } from '@/features/queue/services/queue.service';
import type { FileAttente, StatutQueue } from '@/features/queue/types/queue';
import type { RdvConvertPatientPayload } from '@/features/agenda/types/rdv';
import PatientConversionModal from '@/features/agenda/components/PatientConversionModal';
import type { ConvertibleItem } from '@/features/agenda/components/PatientConversionModal';
import QueueList from '@/features/queue/components/QueueList';
import QueueAddDialog from '@/features/queue/components/QueueAddDialog';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';

function stripSortablePrefix(raw: string): string {
  return raw.replace(/^(mobile-|desktop-)/, '');
}

export default function QueueManager() {
  const [items, setItems] = useState<FileAttente[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isAddDialogOpen, setAddDialogOpen] = useState(false);
  const [conversionData, setConversionData] = useState<{
    item: ConvertibleItem;
    candidats: Array<{ id: string; nom: string; prenom: string; telephone: string | null }>;
  } | null>(null);

  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const data = await queueService.getTodayQueue();
      setItems(data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement de la file');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  const handleStatusChange = async (id: string, newStatus: StatutQueue) => {
    try {
      await queueService.updateStatus(id, { statut: newStatus });
      setItems((prev) => prev.map(item => item.id === id ? { ...item, statut: newStatus } : item));
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la mise à jour');
    }
  };

  const persistOrder = async (ordered: FileAttente[]) => {
    try {
      await queueService.reorder({
        items: ordered.map((item, i) => ({ id: item.id, position: i + 1 })),
      });
      // Synchroniser les positions dans le state local
      // pour que #item.position reflète la nouvelle valeur en base
      setItems(ordered.map((item, i) => ({ ...item, position: i + 1 })));
    } catch {
      toast.error("L'ordre n'a pas pu être enregistré. La file a été rechargée.");
      loadQueue();
    }
  };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    const newItems = [...items];
    const [removed] = newItems.splice(index, 1);
    newItems.splice(index - 1, 0, removed);
    setItems(newItems);
    await persistOrder(newItems);
  };

  const handleMoveDown = async (index: number) => {
    if (index === items.length - 1) return;
    const newItems = [...items];
    const [removed] = newItems.splice(index, 1);
    newItems.splice(index + 1, 0, removed);
    setItems(newItems);
    await persistOrder(newItems);
  };

  const handleRemove = async (id: string) => {
    const ok = await confirm({
      title: 'Retirer ce patient de la file ?',
      confirmLabel: 'Retirer',
      danger: true,
    });
    if (!ok) return;
    try {
      await queueService.removeFromQueue(id);
      toast.success('Patient retiré de la file.');
      loadQueue();
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la suppression');
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = stripSortablePrefix(String(active.id));
    const overId = stripSortablePrefix(String(over.id));

    const oldIndex = items.findIndex((i) => i.id === activeId);
    const newIndex = items.findIndex((i) => i.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;

    const newItems = [...items];
    const [removed] = newItems.splice(oldIndex, 1);
    newItems.splice(newIndex, 0, removed);
    setItems(newItems);

    await persistOrder(newItems);
  };

  const handleViewPatient = useCallback((patientId: string) => {
    router.push(`/dashboard/patients/${patientId}`);
  }, [router]);

  const handleOpenConversion = useCallback(async (item: FileAttente) => {
    let candidats: Array<{ id: string; nom: string; prenom: string; telephone: string | null }> = [];

    if (item.nom_minimal || item.telephone_minimal) {
      try {
        const params = new URLSearchParams();
        if (item.nom_minimal) params.set('search', item.nom_minimal);
        params.set('limit', '10');

        const res = await fetch(`/api/patients?${params.toString()}`);
        if (res.ok) {
          const payload = await res.json();
          candidats = (payload?.data || []).map((p: any) => ({
            id: p.id,
            nom: p.last_name,
            prenom: p.first_name,
            telephone: p.phone,
          }));
        }
      } catch {
        // Échec silencieux — la modale s'ouvre sans candidats
      }
    }

    setConversionData({ item, candidats });
  }, []);

  const handleConvertPatient = useCallback(async (
    itemId: string,
    payload: RdvConvertPatientPayload
  ) => {
    await queueService.convertWalkinToPatient(itemId, payload);
    setConversionData(null);
    loadQueue();
  }, [loadQueue]);

  const closeConversion = useCallback(() => setConversionData(null), []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end sm:justify-start gap-3">
        <button
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors"
          onClick={() => setAddDialogOpen(true)}
        >
          <Plus className="h-4 w-4" />
          Ajouter un patient
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {error && (
          <div className="p-4 bg-red-50 text-red-600 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin mb-4 text-blue-600" />
            <p>Chargement de la file d'attente...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
              <Users className="h-8 w-8 text-slate-400" />
            </div>
            <h3 className="text-sm font-medium text-slate-900">Aucun patient en attente</h3>
            <p className="mt-1 text-sm text-slate-500">La file d'attente d'aujourd'hui est vide.</p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <QueueList
              items={items}
              onStatusChange={handleStatusChange}
              onMoveUp={handleMoveUp}
              onMoveDown={handleMoveDown}
              onRemove={handleRemove}
              onViewPatient={handleViewPatient}
              onCreatePatient={handleOpenConversion}
            />
          </DndContext>
        )}
      </div>

      <QueueAddDialog
        isOpen={isAddDialogOpen}
        onClose={() => setAddDialogOpen(false)}
        onSuccess={loadQueue}
      />

      <PatientConversionModal
        data={conversionData}
        onClose={closeConversion}
        onConfirm={handleConvertPatient}
      />
    </div>
  );
}