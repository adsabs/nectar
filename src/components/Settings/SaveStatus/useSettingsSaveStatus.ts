import { Mutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { userKeys } from '@/api/user/user';

export type SaveStatusKind = 'idle' | 'saving' | 'saved';

export interface ISaveStatusSnapshot {
  kind: SaveStatusKind;
  mutationId?: number;
  variables?: unknown;
}

const SAVED_VISIBLE_MS = 2000;
const IDLE: ISaveStatusSnapshot = { kind: 'idle' };

const getLatestMutation = (mutations: Mutation[]) =>
  mutations.reduce<Mutation | undefined>(
    (latest, mutation) => (!latest || mutation.mutationId > latest.mutationId ? mutation : latest),
    undefined,
  );

const toSnapshot = (kind: SaveStatusKind, mutation: Mutation): ISaveStatusSnapshot => ({
  kind,
  mutationId: mutation.mutationId,
  variables: mutation.state.variables,
});

const deriveSnapshot = (mutations: Mutation[]): ISaveStatusSnapshot => {
  const inFlight = getLatestMutation(mutations.filter((m) => m.state.status === 'loading'));
  if (inFlight) {
    return toSnapshot('saving', inFlight);
  }
  const latest = getLatestMutation(mutations);
  switch (latest?.state.status) {
    case 'success':
      return toSnapshot('saved', latest);
    default:
      return IDLE;
  }
};

const isSameSnapshot = (a: ISaveStatusSnapshot, b: ISaveStatusSnapshot) =>
  a.kind === b.kind && a.mutationId === b.mutationId;

export const useSettingsSaveStatus = (): ISaveStatusSnapshot => {
  const cache = useQueryClient().getMutationCache();
  const [snapshot, setSnapshot] = useState<ISaveStatusSnapshot>(IDLE);
  const [dismissedId, setDismissedId] = useState<number>();

  useEffect(() => {
    const sync = () => {
      const mutations = cache.findAll({ mutationKey: userKeys.updateUserSettings(), exact: true });
      const next = deriveSnapshot(mutations);
      setSnapshot((prev) => (isSameSnapshot(prev, next) ? prev : next));
    };
    sync();
    return cache.subscribe(sync);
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
