import { Layer } from "effect";

import { layerHandlers } from "@/background/handlers";
import { Visits } from "@/background/visits";
import { layerRpcServer, listenForRpcPorts } from "@/shared/rpc/server";
import { runLayer } from "@/shared/run-layer";

// Add every chrome event listener here, before any Effect runs. See `listenForRpcPorts`.
const ports = listenForRpcPorts();

runLayer(layerRpcServer(ports).pipe(Layer.provide(layerHandlers), Layer.provide(Visits.layer)));
