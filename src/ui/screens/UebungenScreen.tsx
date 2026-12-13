import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Cpu,
  Dumbbell,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
import {
  DraggableCardBoard,
  type DraggableBoardItem,
} from '../components/DraggableCardBoard';
import { MuscleGroupIllustration } from '../components/MuscleAnatomyVisual';
import { OptionalFieldDisplay } from '../components/OptionalFieldInput';
import {
  createExercise,
  createMachine,
  createMuscleGroup,
  createSetup,
  deleteMachine,
  listExercises,
  listMachines,
  listMuscleGroups,
  listSetupGroupsForExercise,
  setExerciseArchived,
  updateExercise,
  updateMachine,
  updateSetupAsNewVersion,
} from '../../data/catalog/catalogRepository';
import {
  labelBenchAngle,
  labelBodyPosition,
  labelCableHeight,
  labelEquipment,
  labelLoadType,
  labelPlateEntryMode,
  resolveFieldVisibility,
  type CatalogSettings,
  type ExerciseInput,
  type ExerciseRecord,
  type ExerciseSetupInput,
  type ExerciseSetupRecord,
  type MachineInput,
  type MachineRecord,
  type MuscleGroup,
  type SetupVersionGroup,
} from '../../data/catalog/types';
import { ExerciseFormSheet } from './catalog/ExerciseFormSheet';
import { MachineFormSheet } from './catalog/MachineFormSheet';
import { SetupFormSheet } from './catalog/SetupFormSheet';
import { ExerciseDetailView } from './catalog/ExerciseDetailView';

interface UebungenScreenProps {
  settings: CatalogSettings;
  onDataChanged: () => void;
}

type MainTab = 'katalog' | 'maschinen';

type ActiveOverlay =
  | { kind: 'none' }
  | { kind: 'exercise_form'; editing: ExerciseRecord | null }
  | { kind: 'machine_form'; editing: MachineRecord | null }
  | {
      kind: 'setup_form';
      exercise: ExerciseRecord;
      editing: ExerciseSetupRecord | null;
    };

/**
 * Bereich A – Übungskatalog (max. 3 Taps), Maschinen & versionierte Übungs-Setups (SPEC 3.1–3.5).
 * 3-Tap-Pfad: Tap 1 Muskelgruppe → Tap 2 Bewegung → Tap 3 Equipment/Variante (öffnet Detail & Setups).
 */
export function UebungenScreen({
  settings,
  onDataChanged,
}: UebungenScreenProps) {
  const [activeTab, setActiveTab] = useState<MainTab>('katalog');
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [exercises, setExercises] = useState<ExerciseRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  // 3-Tap-Filterzustand (Muskelgruppe -> Bewegung -> Variante/Übung)
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<
    number | null
  >(null);
  const [selectedMovement, setSelectedMovement] = useState<string | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(
    null
  );
  const [selectedSetupGroups, setSelectedSetupGroups] = useState<
    SetupVersionGroup[]
  >([]);

  const [overlay, setOverlay] = useState<ActiveOverlay>({ kind: 'none' });
  const [confirmDeleteMachineId, setConfirmDeleteMachineId] = useState<
    number | null
  >(null);
  const [showNewMuscleGroupForm, setShowNewMuscleGroupForm] = useState(false);
  const [newMuscleGroupName, setNewMuscleGroupName] = useState('');
  const [savingMuscleGroup, setSavingMuscleGroup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mgs, exs, mchs] = await Promise.all([
        listMuscleGroups(),
        listExercises(true),
        listMachines(),
      ]);
      setMuscleGroups(mgs);
      setExercises(exs);
      setMachines(mchs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Katalog konnte nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadSetups = useCallback(async (exerciseId: number) => {
    const groups = await listSetupGroupsForExercise(exerciseId);
    setSelectedSetupGroups(groups);
  }, []);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  useEffect(() => {
    if (selectedExerciseId !== null) {
      void reloadSetups(selectedExerciseId);
    } else {
      setSelectedSetupGroups([]);
    }
  }, [selectedExerciseId, reloadSetups]);

  const filteredExercises = useMemo(
    () => (showArchived ? exercises : exercises.filter((e) => !e.isArchived)),
    [exercises, showArchived]
  );

  const selectedMuscleGroup = useMemo(
    () => muscleGroups.find((mg) => mg.id === selectedMuscleGroupId) ?? null,
    [muscleGroups, selectedMuscleGroupId]
  );

  const exercisesInMuscleGroup = useMemo(
    () =>
      selectedMuscleGroupId === null
        ? []
        : filteredExercises.filter(
            (e) => e.primaryMuscleGroupId === selectedMuscleGroupId
          ),
    [filteredExercises, selectedMuscleGroupId]
  );

  // Tap 2: eindeutige Bewegungen in der gewählten Muskelgruppe
  const movementsInMuscleGroup = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ex of exercisesInMuscleGroup) {
      counts.set(ex.movement, (counts.get(ex.movement) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [exercisesInMuscleGroup]);

  // Tap 3: Varianten für die gewählte Bewegung
  const variantsForMovement = useMemo(() => {
    if (!selectedMovement) return [];
    return exercisesInMuscleGroup.filter((e) => e.movement === selectedMovement);
  }, [exercisesInMuscleGroup, selectedMovement]);

  const selectedExercise = useMemo(
    () => exercises.find((e) => e.id === selectedExerciseId) ?? null,
    [exercises, selectedExerciseId]
  );

  const handleSaveExercise = async (input: ExerciseInput, editingId?: number) => {
    let targetId: number;
    if (editingId) {
      await updateExercise(editingId, input);
      targetId = editingId;
    } else {
      targetId = await createExercise(input);
    }
    await reloadAll();
    onDataChanged();
    setSelectedMuscleGroupId(input.primaryMuscleGroupId);
    setSelectedMovement(input.movement);
    setSelectedExerciseId(targetId);
    setOverlay({ kind: 'none' });
  };

  const handleCreateMuscleGroup = async (rawName: string): Promise<MuscleGroup> => {
    setSavingMuscleGroup(true);
    setError(null);
    try {
      const created = await createMuscleGroup(rawName);
      await reloadAll();
      onDataChanged();
      setNewMuscleGroupName('');
      setShowNewMuscleGroupForm(false);
      return created;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Muskelgruppe konnte nicht angelegt werden.'
      );
      throw err;
    } finally {
      setSavingMuscleGroup(false);
    }
  };

  const handleToggleArchive = async (exercise: ExerciseRecord) => {
    await setExerciseArchived(exercise.id, !exercise.isArchived);
    await reloadAll();
    onDataChanged();
  };

  const handleSaveMachine = async (input: MachineInput, editingId?: number) => {
    if (editingId) {
      await updateMachine(editingId, input);
    } else {
      await createMachine(input);
    }
    await reloadAll();
    onDataChanged();
    setOverlay({ kind: 'none' });
  };

  const handleDeleteMachine = async (machineId: number) => {
    await deleteMachine(machineId);
    setConfirmDeleteMachineId(null);
    await reloadAll();
    if (selectedExerciseId !== null) {
      await reloadSetups(selectedExerciseId);
    }
    onDataChanged();
  };

  const handleSaveSetup = async (
    input: ExerciseSetupInput,
    previousActiveSetupId?: number
  ) => {
    if (previousActiveSetupId) {
      await updateSetupAsNewVersion(previousActiveSetupId, input);
    } else {
      await createSetup(input);
    }
    await reloadAll();
    await reloadSetups(input.exerciseId);
    onDataChanged();
    setOverlay({ kind: 'none' });
  };

  // Overlay-Formulare (Übung / Maschine / Setup)
  if (overlay.kind === 'exercise_form') {
    return (
      <ExerciseFormSheet
        muscleGroups={muscleGroups}
        existingMovements={movementsInMuscleGroup.map((m) => m.name)}
        initialExercise={overlay.editing}
        defaultMuscleGroupId={selectedMuscleGroupId}
        defaultMovement={selectedMovement ?? ''}
        onCreateMuscleGroup={handleCreateMuscleGroup}
        onSave={handleSaveExercise}
        onCancel={() => setOverlay({ kind: 'none' })}
      />
    );
  }

  if (overlay.kind === 'machine_form') {
    return (
      <MachineFormSheet
        globalFieldConfig={settings.fieldConfig}
        initialMachine={overlay.editing}
        onSave={handleSaveMachine}
        onCancel={() => setOverlay({ kind: 'none' })}
      />
    );
  }

  if (overlay.kind === 'setup_form') {
    return (
      <SetupFormSheet
        exercise={overlay.exercise}
        machines={machines}
        globalEffortType={settings.defaultEffortType}
        globalFieldConfig={settings.fieldConfig}
        editingSetup={overlay.editing}
        onSave={handleSaveSetup}
        onCancel={() => setOverlay({ kind: 'none' })}
      />
    );
  }

  // Detailansicht einer gewählten Übung (nach Tap 3)
  if (activeTab === 'katalog' && selectedExercise) {
    return (
      <ExerciseDetailView
        exercise={selectedExercise}
        setupGroups={selectedSetupGroups}
        machines={machines}
        globalEffortType={settings.defaultEffortType}
        globalFieldConfig={settings.fieldConfig}
        onBack={() => setSelectedExerciseId(null)}
        onEditExercise={() =>
          setOverlay({ kind: 'exercise_form', editing: selectedExercise })
        }
        onToggleArchive={() => void handleToggleArchive(selectedExercise)}
        onCreateSetup={() =>
          setOverlay({
            kind: 'setup_form',
            exercise: selectedExercise,
            editing: null,
          })
        }
        onEditSetupAsNewVersion={(activeSetup) =>
          setOverlay({
            kind: 'setup_form',
            exercise: selectedExercise,
            editing: activeSetup,
          })
        }
      />
    );
  }

  // Aktuelle Tiefe im 3-Tap-Katalog
  const currentStep =
    selectedMuscleGroupId === null ? 1 : selectedMovement === null ? 2 : 3;

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-3.5">
        <p className="text-xs font-medium text-ink-muted">
          Katalog, Maschinen &amp; Setups
        </p>
        <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
          Übungen
        </h1>
      </header>

      {/* Segment-Umschalter: Katalog | Maschinen */}
      <div
        role="tablist"
        aria-label="Bereich A Ansicht"
        className="mb-4 grid grid-cols-2 gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'katalog'}
          onClick={() => setActiveTab('katalog')}
          className={`flex min-h-[var(--spacing-touch)] items-center justify-center gap-2 rounded-[var(--radius-sm)] text-sm font-semibold transition-colors ${
            activeTab === 'katalog'
              ? 'bg-accent text-ink-on-accent'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Dumbbell className="h-4 w-4" aria-hidden="true" />
          <span>Katalog ({filteredExercises.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'maschinen'}
          onClick={() => setActiveTab('maschinen')}
          className={`flex min-h-[var(--spacing-touch)] items-center justify-center gap-2 rounded-[var(--radius-sm)] text-sm font-semibold transition-colors ${
            activeTab === 'maschinen'
              ? 'bg-accent text-ink-on-accent'
              : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Cpu className="h-4 w-4" aria-hidden="true" />
          <span>Maschinen ({machines.length})</span>
        </button>
      </div>

      {error && (
        <AppCard className="mb-3 border-[var(--color-score-1)]">
          <p className="text-xs font-semibold text-[var(--color-score-1)]">
            {error}
          </p>
        </AppCard>
      )}

      {/* ===== TAB 1: 3-TAP-ÜBUNGSKATALOG ===== */}
      {activeTab === 'katalog' && (
        <div className="flex flex-1 flex-col">
          {/* 3-Tap-Pfad / Breadcrumb */}
          <nav
            aria-label="3-Tap-Filterpfad"
            className="mb-3 grid grid-cols-3 gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedMuscleGroupId(null);
                setSelectedMovement(null);
              }}
              className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-left transition-colors ${
                currentStep === 1
                  ? 'border-[var(--color-accent-border)] bg-accent-soft'
                  : 'border-hairline bg-surface'
              }`}
            >
              <span className="block font-mono text-[10px] text-ink-muted">
                1. Muskel
              </span>
              <span className="block truncate text-xs font-semibold text-ink">
                {selectedMuscleGroup?.name ?? 'Wählen'}
              </span>
            </button>

            <button
              type="button"
              disabled={selectedMuscleGroupId === null}
              onClick={() => setSelectedMovement(null)}
              className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-left transition-colors disabled:opacity-45 ${
                currentStep === 2
                  ? 'border-[var(--color-accent-border)] bg-accent-soft'
                  : 'border-hairline bg-surface'
              }`}
            >
              <span className="block font-mono text-[10px] text-ink-muted">
                2. Bewegung
              </span>
              <span className="block truncate text-xs font-semibold text-ink">
                {selectedMovement ?? 'Wählen'}
              </span>
            </button>

            <div
              className={`flex min-h-[var(--spacing-touch)] flex-col justify-center rounded-[var(--radius-sm)] border px-2 ${
                currentStep === 3
                  ? 'border-[var(--color-accent-border)] bg-accent-soft'
                  : 'border-hairline bg-surface opacity-45'
              }`}
            >
              <span className="block font-mono text-[10px] text-ink-muted">
                3. Variante
              </span>
              <span className="block truncate text-xs font-semibold text-ink">
                {currentStep === 3
                  ? `${variantsForMovement.length} Treffer`
                  : '–'}
              </span>
            </div>
          </nav>

          {/* Inhalt je Filter-Schritt */}
          <div className="flex-1">
            {loading && exercises.length === 0 ? (
              <AppCard>
                <p className="py-4 text-center text-xs text-ink-muted">
                  Lade Übungskatalog …
                </p>
              </AppCard>
            ) : currentStep === 1 ? (
              /* TAP 1: Muskelgruppe mit Anatomie-Illustration + eigene Gruppe anlegen */
              <div className="space-y-3">
                <DraggableCardBoard
                  storageKey="train_thrive_uebungen_muscles"
                  forceTwoColumns
                  gapClass="gap-2.5"
                  items={muscleGroups.map((mg): DraggableBoardItem => {
                    const count = filteredExercises.filter(
                      (e) => e.primaryMuscleGroupId === mg.id
                    ).length;
                    return {
                      id: `mg-${mg.id}`,
                      label: mg.name,
                      render: (dragHandle) => (
                        <div className="flex min-h-[82px] items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface py-2 pr-2.5 pl-1.5 transition-colors hover:border-[var(--color-accent-border)] hover:bg-surface-elevated">
                          {dragHandle}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMuscleGroupId(mg.id);
                              setSelectedMovement(null);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-accent"
                          >
                            <MuscleGroupIllustration
                              muscleName={mg.name}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink">
                                {mg.name}
                              </span>
                              <span className="mt-0.5 block font-mono text-[11px] text-ink-muted tabular-nums">
                                {count} {count === 1 ? 'Übung' : 'Übungen'}
                              </span>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-ink-muted"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      ),
                    };
                  })}
                />

                {/* Eigene Muskelgruppe hinzufügen (z. B. Adduktoren, Abduktoren, Nacken) */}
                {showNewMuscleGroupForm ? (
                  <AppCard className="space-y-3 border-[var(--color-accent-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">
                        Neue Muskelgruppe anlegen
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowNewMuscleGroupForm(false)}
                        className="text-xs font-medium text-ink-muted hover:text-ink"
                      >
                        Schließen
                      </button>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <MuscleGroupIllustration
                        muscleName={newMuscleGroupName || 'Adduktoren'}
                        size="sm"
                      />
                      <input
                        type="text"
                        value={newMuscleGroupName}
                        onChange={(e) => setNewMuscleGroupName(e.target.value)}
                        placeholder="z. B. Adduktoren, Abduktoren, Nacken …"
                        className="min-h-[var(--spacing-touch)] min-w-0 flex-1 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Adduktoren', 'Abduktoren', 'Nacken', 'Unterarme', 'Unterer Rücken']
                        .filter(
                          (suggestion) =>
                            !muscleGroups.some(
                              (mg) =>
                                mg.name.toLowerCase() ===
                                suggestion.toLowerCase()
                            )
                        )
                        .map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => setNewMuscleGroupName(suggestion)}
                            className="min-h-[34px] rounded-[var(--radius-sm)] border border-hairline bg-oled px-2.5 text-xs font-medium text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink"
                          >
                            + {suggestion}
                          </button>
                        ))}
                    </div>
                    <button
                      type="button"
                      disabled={savingMuscleGroup || !newMuscleGroupName.trim()}
                      onClick={() => {
                        void handleCreateMuscleGroup(newMuscleGroupName).then(
                          (created) => {
                            setSelectedMuscleGroupId(created.id);
                            setSelectedMovement(null);
                          }
                        );
                      }}
                      className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3 text-xs font-bold text-ink-on-accent disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {savingMuscleGroup
                          ? 'Speichere …'
                          : 'Muskelgruppe speichern'}
                      </span>
                    </button>
                  </AppCard>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewMuscleGroupForm(true)}
                    className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-white/15 bg-surface/60 px-3 text-xs font-semibold text-ink-secondary transition-colors hover:border-[var(--color-accent-border)] hover:text-ink"
                  >
                    <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>Eigene Muskelgruppe hinzufügen (z. B. Adduktoren)</span>
                  </button>
                )}
              </div>
            ) : currentStep === 2 ? (
              /* TAP 2: Bewegung */
              <div className="space-y-2.5">
                {selectedMuscleGroup && (
                  <div className="flex items-center gap-3 rounded-[var(--radius-control)] bg-surface px-3 py-2.5">
                    <MuscleGroupIllustration
                      muscleName={selectedMuscleGroup.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {selectedMuscleGroup.name}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {exercisesInMuscleGroup.length}{' '}
                        {exercisesInMuscleGroup.length === 1
                          ? 'Übung'
                          : 'Übungen'}{' '}
                        in {movementsInMuscleGroup.length}{' '}
                        {movementsInMuscleGroup.length === 1
                          ? 'Bewegung'
                          : 'Bewegungen'}
                      </p>
                    </div>
                  </div>
                )}

                {movementsInMuscleGroup.length === 0 ? (
                  <AppCard>
                    <p className="text-sm font-semibold text-ink">
                      Noch keine Übungen in „{selectedMuscleGroup?.name}“
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Lege unten direkt deine erste Übung für diese Muskelgruppe
                      an.
                    </p>
                  </AppCard>
                ) : (
                  <DraggableCardBoard
                    storageKey={`train_thrive_uebungen_movements_${selectedMuscleGroupId ?? 'all'}`}
                    gapClass="gap-2.5"
                    items={movementsInMuscleGroup.map(
                      (mv): DraggableBoardItem => ({
                        id: `mv-${mv.name}`,
                        label: mv.name,
                        render: (dragHandle) => (
                          <div className="flex min-h-[var(--spacing-touch-lg)] w-full items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface py-2.5 pr-4 pl-2 transition-colors hover:border-[var(--color-accent-border)] hover:bg-surface-elevated">
                            {dragHandle}
                            <button
                              type="button"
                              onClick={() => setSelectedMovement(mv.name)}
                              className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
                            >
                              <div className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-ink">
                                  {mv.name}
                                </span>
                                <span className="block font-mono text-[11px] text-ink-muted tabular-nums">
                                  {mv.count}{' '}
                                  {mv.count === 1 ? 'Variante' : 'Varianten'}
                                </span>
                              </div>
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-accent"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        ),
                      })
                    )}
                  />
                )}
              </div>
            ) : (
              /* TAP 3: Equipment / Variante */
              <DraggableCardBoard
                storageKey={`train_thrive_uebungen_variants_${selectedMuscleGroupId ?? 'all'}_${selectedMovement ?? 'all'}`}
                gapClass="gap-2.5"
                items={variantsForMovement.map((ex): DraggableBoardItem => {
                  const detailLine = [
                    labelEquipment(ex.equipment),
                    labelLoadType(ex.loadType),
                    labelBenchAngle(ex.benchAngle),
                    labelBodyPosition(ex.bodyPosition),
                    labelCableHeight(ex.cableHeight)
                      ? `Kabel ${labelCableHeight(ex.cableHeight)}`
                      : null,
                    ex.variantNote,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return {
                    id: `ex-${ex.id}`,
                    label: ex.resolvedDisplayName,
                    render: (dragHandle) => (
                      <div className="flex min-h-[var(--spacing-touch-lg)] w-full items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface py-3 pr-4 pl-2 transition-colors hover:border-[var(--color-accent-border)] hover:bg-surface-elevated">
                        {dragHandle}
                        <button
                          type="button"
                          onClick={() => setSelectedExerciseId(ex.id)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-ink">
                              {ex.resolvedDisplayName}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-ink-muted">
                              {detailLine}
                              {ex.isArchived ? ' · Archiviert' : ''}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                ex.activeSetupCount > 0
                                  ? 'text-headline'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {ex.activeSetupCount > 0
                                ? `${ex.activeSetupCount} Setup${
                                    ex.activeSetupCount > 1 ? 's' : ''
                                  }`
                                : 'Setups'}
                            </span>
                            <ChevronRight
                              className="h-4 w-4 text-ink-muted"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      </div>
                    ),
                  };
                })}
              />
            )}

            {/* Optional: Archivierte ein-/ausblenden */}
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setShowArchived((prev) => !prev)}
                className="min-h-[var(--spacing-touch)] px-2 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {showArchived
                  ? 'Archivierte Übungen ausblenden'
                  : 'Archivierte Übungen anzeigen'}
              </button>
            </div>
          </div>

          {/* Einhändiger Haupt-Button im unteren Bildschirmdrittel */}
          <div className="mt-2">
            <button
              type="button"
              onClick={() =>
                setOverlay({ kind: 'exercise_form', editing: null })
              }
              className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-ink"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              <span>Neue Übung anlegen</span>
            </button>
          </div>
        </div>
      )}

      {/* ===== TAB 2: MASCHINEN ===== */}
      {activeTab === 'maschinen' && (
        <div className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-3">
            {machines.length === 0 ? (
              <AppCard>
                <p className="text-sm font-semibold text-ink">
                  Noch keine Maschinen gespeichert
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Lege deine Studio-Maschinen mit Ladeart (Plate Loaded inkl.
                  „Gesamt“ / „Pro Seite“, Stack/Pin oder Kabel), Baujahr und
                  optionalen Feld-Overrides an.
                </p>
              </AppCard>
            ) : (
              <DraggableCardBoard
                storageKey="train_thrive_uebungen_machines"
                gapClass="gap-3"
                items={machines.map((machine): DraggableBoardItem => {
                  const yearVis = resolveFieldVisibility(
                    'manufacture_year',
                    settings.fieldConfig,
                    machine.fieldOverrides
                  );
                  const overrideCount = Object.keys(machine.fieldOverrides).length;
                  const confirmingDelete = confirmDeleteMachineId === machine.id;

                  return {
                    id: `machine-${machine.id}`,
                    label: machine.name,
                    render: (dragHandle) => (
                      <AppCard className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-1.5">
                            {dragHandle}
                            <div className="min-w-0">
                              <h2 className="font-display text-base font-bold text-ink">
                                {machine.name}
                              </h2>
                              <p className="mt-0.5 text-xs text-ink-secondary">
                                {labelLoadType(machine.loadType)}
                                {machine.loadType === 'plate_loaded'
                                  ? ` · Eingabe: ${labelPlateEntryMode(
                                      machine.plateEntryMode
                                    )}`
                                  : ''}
                                {machine.hasAdjustableCam
                                  ? ' · Verstellbare Cam'
                                  : ''}
                              </p>
                            </div>
                          </div>
                          {overrideCount > 0 && (
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-accent-secondary tabular-nums">
                              {overrideCount} Override
                              {overrideCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>

                        <div className="divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-oled px-3 py-1">
                          <OptionalFieldDisplay
                            label="Hersteller"
                            value={machine.manufacturer}
                          />
                          {yearVis.visible && (
                            <OptionalFieldDisplay
                              label="Baujahr"
                              value={machine.manufactureYear}
                            />
                          )}
                        </div>

                        {machine.notes && (
                          <p className="text-xs leading-relaxed text-ink-muted">
                            {machine.notes}
                          </p>
                        )}

                        {confirmingDelete ? (
                          <div className="rounded-[var(--radius-sm)] border border-[var(--color-score-1)] bg-oled p-2.5">
                            <p className="text-xs text-ink">
                              Maschine wirklich löschen? Verknüpfte Setups bleiben
                              erhalten (Maschinen-Verweis wird geleert).
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMachineId(null)}
                                className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border border-hairline bg-surface text-xs font-semibold text-ink-secondary"
                              >
                                Abbrechen
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeleteMachine(machine.id)
                                }
                                className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] bg-[var(--color-score-1)] text-xs font-bold text-oled"
                              >
                                Ja, löschen
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setOverlay({
                                  kind: 'machine_form',
                                  editing: machine,
                                })
                              }
                              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-pressed"
                            >
                              <Pencil
                                className="h-3.5 w-3.5 text-accent"
                                aria-hidden="true"
                              />
                              <span>Bearbeiten</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteMachineId(machine.id)
                              }
                              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-muted hover:text-[var(--color-score-1)]"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Löschen</span>
                            </button>
                          </div>
                        )}
                      </AppCard>
                    ),
                  };
                })}
              />
            )}
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => setOverlay({ kind: 'machine_form', editing: null })}
              className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-ink"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              <span>Neue Maschine anlegen</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
