import type { ReactNode } from 'react';
import { ImperativeScreen } from '@/components/ImperativeScreen';
import type { ScreenId } from '@/router';
import { DefenseScreen } from '@/screens/DefenseScreen';
import { HistoryScreen } from '@/screens/HistoryScreen';
import { renderDesigner } from '@/ui/designer';
import { PlaybookScreen } from '@/screens/PlaybookScreen';
import { ScoutScreen } from '@/screens/ScoutScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { WristbandScreen } from '@/screens/WristbandScreen';

/**
 * What each route shows. A screen still built imperatively goes through the
 * ImperativeScreen bridge; when a screen is ported to React, replace its entry
 * with the component, e.g. `designer: () => <DesignerScreen />`.
 */
export const SCREEN_VIEWS: Record<ScreenId, () => ReactNode> = {
  designer: () => <ImperativeScreen render={renderDesigner} />,
  playbook: () => <PlaybookScreen />,
  defense: () => <DefenseScreen />,
  wristband: () => <WristbandScreen />,
  scout: () => <ScoutScreen />,
  settings: () => <SettingsScreen />,
  history: () => <HistoryScreen />,
};
