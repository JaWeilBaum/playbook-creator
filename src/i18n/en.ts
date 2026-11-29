export const en = {
  appName: 'Playbook Creator',
  'nav.designer': 'Designer',
  'nav.playbook': 'Playbook',
  'nav.defense': 'Defense',
  'nav.wristband': 'Wristband & call sheet',
  'nav.scout': 'Self-scout',
  'nav.settings': 'Settings',
  'nav.history': 'History',
  'stub.comingSoon': 'Coming soon',
  'designer.formation': 'Formation',
  'designer.strength': 'Strength',
  'designer.strength.R': 'Right',
  'designer.strength.L': 'Left',
  'designer.modifier': 'Modifier',
  'designer.modifier.none': 'None',
  'designer.qDepth': 'QB depth (yd)',
  'designer.ballSpot': 'Ball to goal line (yd)',
} as const;

export type TextKey = keyof typeof en;

export function t(key: TextKey): string {
  return en[key];
}
