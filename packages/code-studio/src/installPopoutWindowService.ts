import { getPopoutWindowService } from '@deephaven/utils';

// Must run before any other module keeps references to the timer functions
getPopoutWindowService().install();
