export type Market = { symbol: string; display_name: string; market: string; submarket: string; pipSize?: number };
export type Tick = { epoch: number; quote: number; digit?: number; pipSize?: number; historical?: boolean };
export type ConnectionState = "connecting" | "connected" | "disconnected" | "error";
export type Signal = { id: string; symbol: string; direction: "MATCHES"; digit: number; patternKey?: string; reference: number; createdAt: number; confidence: number; reason: string; patternMatches: number; status: "OPEN" | "EXPIRED"; sampleSize?: number; recentSampleSize?: number; targetFrequency?: number; recentFrequency?: number; transitionRate?: number; recentTransitionRate?: number; recentTransitionSamples?: number; frequencyLift?: number | null; transitionLift?: number | null };
