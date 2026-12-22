import React, { Component } from 'react';
import Log from '@deephaven/log';
import { getOwnerDocument } from '@deephaven/utils';
import ContextActionUtils from './ContextActionUtils';
import type { ContextAction, ContextActionEvent } from './ContextActionUtils';

const log = Log.module('GlobalContextAction');

interface GlobalContextActionProps {
  action: ContextAction;
}

class GlobalContextAction extends Component<GlobalContextActionProps> {
  constructor(props: GlobalContextActionProps) {
    super(props);

    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  componentDidMount(): void {
    // Global within the window it renders in, which may be a popout window
    this.body = getOwnerDocument(this.marker.current).body;
    this.body.addEventListener('contextmenu', this.handleContextMenu);
    this.body.addEventListener('keydown', this.handleKeyDown);
  }

  componentWillUnmount(): void {
    this.body?.removeEventListener('contextmenu', this.handleContextMenu);
    this.body?.removeEventListener('keydown', this.handleKeyDown);
  }

  /** Rendered element used only to find which document this action is in */
  marker = React.createRef<HTMLSpanElement>();

  /** Body the listeners were added to, kept so they're removed from it */
  body?: HTMLElement;

  handleContextMenu(evt: MouseEvent): void {
    const e = evt as ContextActionEvent;
    if (e.contextActions == null) {
      e.contextActions = [];
    }

    const { action } = this.props;

    if (action.title == null && !action.menuElement) {
      return;
    }

    if (e.contextActions == null) {
      e.contextActions = [];
    }

    e.contextActions.push(action);

    log.debug(
      'Received context menu event at global action! Menu items are now: ',
      e.contextActions
    );
  }

  handleKeyDown(e: KeyboardEvent): void {
    const { action } = this.props;
    if (
      !ContextActionUtils.actionsDisabled &&
      action.shortcut !== undefined &&
      action.shortcut.matchesEvent(e)
    ) {
      log.debug('Global hotkey matched!', e);

      action.action?.(e);

      e.preventDefault();
      e.stopPropagation();
    }
  }

  render(): JSX.Element {
    return <span ref={this.marker} hidden />;
  }
}

export default GlobalContextAction;
