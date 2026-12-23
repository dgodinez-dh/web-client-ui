import React from 'react';
import { UNSAFE_PortalProvider as PortalProvider } from 'react-aria';
import { getOwnerDocument } from '@deephaven/utils';

export type OwnerDocumentPortalProviderProps = {
  /** Node in the document overlays should render into, or the document itself */
  node: Node | null;
  children: React.ReactNode;
};

/**
 * Renders overlays such as popovers, menus and tooltips into the document of a
 * node. React context comes from where content is rendered, so content portaled
 * into a popout window from the main window needs this to show its overlays in
 * the popout.
 * @param props.node Node in the document overlays should render into
 * @param props.children Content whose overlays should render into that document
 * @returns The content with overlays rendered into the node's document
 */
export function OwnerDocumentPortalProvider({
  node,
  children,
}: OwnerDocumentPortalProviderProps): JSX.Element {
  if (node == null) {
    // eslint-disable-next-line react/jsx-no-useless-fragment
    return <>{children}</>;
  }
  return (
    <PortalProvider getContainer={() => getOwnerDocument(node).body}>
      {children}
    </PortalProvider>
  );
}

export default OwnerDocumentPortalProvider;
