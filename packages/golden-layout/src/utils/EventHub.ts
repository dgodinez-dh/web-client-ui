import EventEmitter from './EventEmitter';

/**
 * Event emitter for components to communicate with each other. Layouts in
 * popout windows share the main layout's hub.
 */
class EventHub extends EventEmitter {}

export default EventHub;
