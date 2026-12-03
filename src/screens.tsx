import type { ReactNode } from 'react';
import { ImperativeScreen } from '@/components/ImperativeScreen';
import type { ScreenId } from '@/router';
import { renderDefense } from '@/ui/defense';
import { renderDesigner } from '@/ui/designer';
import { renderHistory } from '@/ui/history';
import { renderPlaybook } from '@/ui/playbook';
import { renderScout } from '@/ui/scout';
import { renderSettings } from '@/ui/settings';
import { renderWristband } from '@/ui/wristband';

/**
 * What each route shows. A screen still built imperatively goes through the
 * ImperativeScreen bridge; when a screen is ported to React, replace its entry
 * with the component, e.g. `designer: () => <DesignerScreen />`.
 */
export const SCREEN_VIEWS: Record<ScreenId, () => ReactNode> = {
  designer: () => <ImperativeScreen render={renderDesigner} />,
  playbook: () => <ImperativeScreen render={renderPlaybook} />,
  defense: () => <ImperativeScreen render={renderDefense} />,
  wristband: () => <ImperativeScreen render={renderWristband} />,
  scout: () => <ImperativeScreen render={renderScout} />,
  settings: () => <ImperativeScreen render={renderSettings} />,
  history: () => <ImperativeScreen render={renderHistory} />,
};
