import { readMatch } from './readMatch';
import type { ImportRequest } from './import';

self.onmessage = async (event: MessageEvent<ImportRequest>) => {
  self.postMessage(await readMatch(event.data));
};
