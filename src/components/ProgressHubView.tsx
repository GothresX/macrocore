import React, { useState } from 'react';
import {
  CheckInRecord,
  LoggedFoodEntry,
  MacroTargets,
  ProgressPhoto,
  TapeMeasurement,
  UserProfile,
  WeightEntry,
} from '../types';
import { ProgressView } from './ProgressView';
import { BodyView } from './BodyView';

type ProgressSubTab = 'tdee' | 'body' | 'photos';

interface ProgressHubViewProps {
  profile: UserProfile;
  targets: MacroTargets;
  weights: WeightEntry[];
  entries: LoggedFoodEntry[];
  checkIns: CheckInRecord[];
  tapeMeasurements: TapeMeasurement[];
  photos: ProgressPhoto[];
  onLogWeight: (entry: WeightEntry) => void;
  onDeleteWeight: (date: string) => void;
  onAcceptCheckIn: (newTargets: MacroTargets, record: Omit<CheckInRecord, 'id'>) => void;
  onAddTapeMeasurement: (m: Omit<TapeMeasurement, 'id'>) => void;
  onDeleteTapeMeasurement: (id: string) => void;
  onAddPhoto: (photo: ProgressPhoto) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
}

export const ProgressHubView: React.FC<ProgressHubViewProps> = (props) => {
  const [subTab, setSubTab] = useState<ProgressSubTab>('tdee');

  return (
    <div className="space-y-4 pb-safe pt-2">
      {/* Unified 3-pill sub-navigation matching Hybrid Coach's clean pattern */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#09090B] border border-zinc-900">
        {(
          [
            { id: 'tdee', label: 'TDEE y Peso' },
            { id: 'body', label: 'Medidas y %' },
            { id: 'photos', label: `Fotos (${props.photos.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className="py-2 rounded-xl text-xs font-medium transition-colors"
            style={
              subTab === t.id
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }
                : { color: '#71717A' }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'tdee' && (
        <ProgressView
          profile={props.profile}
          targets={props.targets}
          weights={props.weights}
          entries={props.entries}
          checkIns={props.checkIns}
          onLogWeight={props.onLogWeight}
          onDeleteWeight={props.onDeleteWeight}
          onAcceptCheckIn={props.onAcceptCheckIn}
        />
      )}

      {(subTab === 'body' || subTab === 'photos') && (
        <BodyView
          profile={props.profile}
          weights={props.weights}
          tapeMeasurements={props.tapeMeasurements}
          photos={props.photos}
          activeSection={subTab === 'body' ? 'overview' : 'photos'}
          onLogWeight={props.onLogWeight}
          onAddTapeMeasurement={props.onAddTapeMeasurement}
          onDeleteTapeMeasurement={props.onDeleteTapeMeasurement}
          onAddPhoto={props.onAddPhoto}
          onDeletePhoto={props.onDeletePhoto}
        />
      )}
    </div>
  );
};
