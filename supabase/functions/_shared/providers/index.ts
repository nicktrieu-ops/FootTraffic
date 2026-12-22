import { getTrafficProvider, TrafficProvider } from "../provider.ts";
import { phase1Adapter } from "./phase1.ts";
import { phase2Adapter } from "./phase2.ts";
import { phase3Adapter } from "./phase3.ts";
import { TrafficAdapter } from "./types.ts";

const ADAPTERS: Record<TrafficProvider, TrafficAdapter> = {
  phase1_free: phase1Adapter,
  phase2_forecast: phase2Adapter,
  phase3_live: phase3Adapter,
};

export function getAdapter(): TrafficAdapter {
  return ADAPTERS[getTrafficProvider()];
}
