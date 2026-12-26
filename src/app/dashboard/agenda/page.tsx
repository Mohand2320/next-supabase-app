'use client';

import React from 'react';
import { useAgenda } from '@/features/agenda/hooks/useAgenda';
import AgendaHeader from '@/features/agenda/components/AgendaHeader';
import AgendaCalendar from '@/features/agenda/components/AgendaCalendar';
import RdvDrawer from '@/features/agenda/components/RdvDrawer';
import RdvCreateModal from '@/features/agenda/components/RdvCreateModal';
import RdvCancelModal from '@/features/agenda/components/RdvCancelModal';
import PatientConversionModal from '@/features/agenda/components/PatientConversionModal';

export default function AgendaPage() {
  const agenda = useAgenda();

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] sm:h-screen bg-white">
      <AgendaHeader
        currentDate={agenda.currentDate}
        view={agenda.view}
        onViewChange={agenda.setView}
        onPrev={agenda.goPrev}
        onNext={agenda.goNext}
        onToday={agenda.goToday}
        onNewRdv={() => agenda.openCreateModal()}
      />

      {agenda.error && (
        <div role="alert" className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 sm:px-8">
          <span>Les rendez-vous n&apos;ont pas pu être chargés : {agenda.error}</span>
          <button type="button" onClick={agenda.reload} className="shrink-0 underline">Réessayer</button>
        </div>
      )}

      <AgendaCalendar
        currentDate={agenda.currentDate}
        view={agenda.view}
        rdvs={agenda.rdvs}
        loading={agenda.loading}
        onRdvClick={agenda.openDrawer}
        onSlotClick={(date) => agenda.openCreateModal(date)}
      />

      {/* Modals & Drawers */}
      <RdvDrawer
        rdv={agenda.selectedRdv}
        isOpen={agenda.drawerOpen}
        onClose={agenda.closeDrawer}
        onConfirmer={agenda.handleConfirmer}
        onTerminer={agenda.handleTerminer}
        onAnnuler={agenda.openCancelModal}
        onDelete={agenda.handleDelete}
        onConvert={agenda.openConversion}
      />

      {agenda.createModalOpen && (
        <RdvCreateModal
          isOpen={agenda.createModalOpen}
          onClose={agenda.closeCreateModal}
          onSubmit={agenda.handleCreateRdv}
          prefilledDate={agenda.prefilledDate}
        />
      )}

      {agenda.cancelModalOpen && agenda.selectedRdv && (
        <RdvCancelModal
          isOpen={agenda.cancelModalOpen}
          onClose={agenda.closeCancelModal}
          onConfirm={async (origine) => {
            await agenda.handleAnnuler(agenda.selectedRdv!.id, origine);
            agenda.closeDrawer();
          }}
        />
      )}

      {agenda.conversionData && (
        <PatientConversionModal
          data={agenda.conversionData}
          onClose={agenda.closeConversion}
          onConfirm={agenda.handleConvertPatient}
        />
      )}
    </div>
  );
}
