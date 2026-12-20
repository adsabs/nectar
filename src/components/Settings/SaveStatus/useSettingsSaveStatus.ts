import { Mutation, MutationCache, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { IADSApiUserDataParams, IADSApiUserDataResponse } from '@/api/user/types';
import { userKeys } from '@/api/user/user';

type SettingsMutation = Mutation<IADSApiUserDataResponse, unknown, Partial<IADSApiUserDataParams>>;

export type SaveStatusKind = 'idle' | 'saving' | 'saved' | 'error';

export interface ISaveStatusSnapshot {
  kind: SaveStatusKind;
  mutationId?: number;
  variables?: Partial<IADSApiUserDataParams>;
}

const SAVED_VISIBLE_MS = 2000;
const IDLE: ISaveStatusSnapshot = { kind: 'idle' };

const getLatestMutation = (mutations: SettingsMutation[]) =>
  mutations.reduce<SettingsMutation | undefined>(
    (latest, mutation) => (!latest || mutation.mutationId > latest.mutationId ? mutation : latest),
    undefined,
  );

const toSnapshot = (kind: SaveStatusKind, mutation: SettingsMutation): ISaveStatusSnapshot => ({
  kind,
  mutationId: mutation.mutationId,
  variables: mutation.state.variables,
});

const deriveSnapshot = (mutations: SettingsMutation[]): ISaveStatusSnapshot => {
  const inFlight = getLatestMutation(mutations.filter((m) => m.state.status === 'loading'));
  if (inFlight) {
    return toSnapshot('saving', inFlight);
  }
  const latest = getLatestMutation(mutations);
  switch (latest?.state.status) {
    case 'success':
      return toSnapshot('saved', latest);
    case 'error':
      return toSnapshot('error', latest);
    default:
      return IDLE;
  }
};

const findSettingsMutations = (cache: MutationCache) =>
  cache.findAll({
    mutationKey: userKeys.updateUserSettings(),
    exact: true,
  }) as unknown as SettingsMutation[];

const getNewestId = (mutations: SettingsMutation[]) => getLatestMutation(mutations)?.mutationId ?? 0;

const isSameSnapshot = (a: ISaveStatusSnapshot, b: ISaveStatusSnapshot) =>
  a.kind === b.kind && a.mutationId === b.mutationId;

export const useSettingsSaveStatus = (): ISaveStatusSnapshot => {
  const cache = useQueryClient().getMutationCache();
  const cutoffRef = useRef<number>();
  if (cutoffRef.current === undefined) {
    cutoffRef.current = getNewestId(findSettingsMutations(cache));
  }
  const [snapshot, setSnapshot] = useState<ISaveStatusSnapshot>(IDLE);
  const [dismissedId, setDismissedId] = useState<number>();

  useEffect(() => {
    const sync = () => {
      const cutoff = cutoffRef.current ?? 0;
      const mutations = findSettingsMutations(cache).filter((m) => m.mutationId > cutoff);
      const next = deriveSnapshot(mutations);
      setSnapshot((prev) => (isSameSnapshot(prev, next) ? prev : next));
    };
    sync();
    return cache.subscribe((event) => {
      if (event.type === 'added' || event.type === 'removed' || event.type === 'updated') {
        sync();
      }
    });
  }, [cache]);

  const { kind, mutationId } = snapshot;
  useEffect(() => {
    if (kind !== 'saved') {
      return;
    }
    const timer = setTimeout(() => setDismissedId(mutationId), SAVED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [kind, mutationId]);

  return kind === 'saved' && mutationId === dismissedId ? IDLE : snapshot;
};
