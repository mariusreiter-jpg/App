import { createContext, useContext } from 'react';

export const TabletLandscapeContext = createContext<boolean>(false);

export function useIsTabletLandscape(): boolean {
  return useContext(TabletLandscapeContext);
}
