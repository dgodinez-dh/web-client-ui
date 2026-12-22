import React from 'react';
import {
  type DashboardPanelProps,
  type DashboardPluginComponentProps,
  type PanelComponentType,
  type PanelDehydrateFunction,
  type PanelHydrateFunction,
  type PanelRegistrationOptions,
} from '../DashboardPlugin';

/**
 * Registers a given panel component. Also runs a `useEffect` that will
 * automatically de-register then panel on unmount.
 * @param registerComponent
 * @param ComponentType
 * @param hydrate
 * @param dehydrate
 * @param options Options for the panel, such as whether it can pop out
 */
export default function usePanelRegistration<
  P extends DashboardPanelProps,
  C extends React.ComponentType<P>,
>(
  registerComponent: DashboardPluginComponentProps['registerComponent'],
  ComponentType: PanelComponentType<P, C>,
  hydrate?: PanelHydrateFunction,
  dehydrate?: PanelDehydrateFunction,
  options?: PanelRegistrationOptions
): void {
  const name = ComponentType.COMPONENT ?? ComponentType.displayName;

  if (name == null) {
    throw new Error(
      'ComponentType must have a `COMPONENT` or `displayName` attribute.'
    );
  }

  React.useEffect(() => {
    const deregister = registerComponent(
      name,
      ComponentType,
      hydrate,
      dehydrate,
      options
    );

    return () => {
      deregister();
    };
  }, [ComponentType, dehydrate, hydrate, name, options, registerComponent]);
}
