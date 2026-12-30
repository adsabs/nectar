import { createContext, useContext } from 'react';
import type { ReactElement, ReactNode } from 'react';
import Shepherd from 'shepherd.js';
import type { ShepherdBase } from 'shepherd.js';

interface ShepherdContextValue {
  Shepherd: ShepherdBase;
}

const ShepherdContext = createContext<ShepherdContextValue | null>(null);

export const ShepherdJourneyProvider = ({ children }: { children?: ReactNode }): ReactElement => (
  <ShepherdContext.Provider value={{ Shepherd }}>{children}</ShepherdContext.Provider>
);

export const useShepherd = (): ShepherdBase => {
  const context = useContext(ShepherdContext);
  if (!context) {
    throw new Error('useShepherd must be used within a ShepherdJourneyProvider');
  }
  return context.Shepherd;
};
