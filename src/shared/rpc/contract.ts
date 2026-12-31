import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { StorageError } from "@/shared/extension-storage";
import { SettingsPatch } from "@/shared/settings";

/** Everything that popup, options and content scripts can ask the background to do. */
export class BackgroundRpcs extends RpcGroup.make(
  Rpc.make("RecordVisit", { success: Schema.Int, error: StorageError }),
  Rpc.make("GetVisits", { success: Schema.Int, error: StorageError }),
  Rpc.make("ResetVisits", { success: Schema.Void, error: StorageError }),
  Rpc.make("PatchSettings", { payload: SettingsPatch, success: Schema.Void, error: StorageError }),
  Rpc.make("ResetSettings", { success: Schema.Void, error: StorageError }),
) {}

type BackgroundRpcTag = Rpc.Tag<RpcGroup.Rpcs<typeof BackgroundRpcs>>;

/**
 * Content scripts run inside pages you do not control, so they only reach the
 * calls listed here. Extension pages can make every call.
 */
export const contentScriptRpcs: ReadonlySet<string> = new Set<BackgroundRpcTag>(["RecordVisit"]);

export const RPC_PORT_NAME = "background-rpc";
