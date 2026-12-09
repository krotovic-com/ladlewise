import "server-only";

import { serverEnv } from "@/lib/env";
import { type FileStorage, localStorage } from "./index";

export function getStorage(): FileStorage {
  return localStorage(serverEnv().UPLOADS_DIR);
}
