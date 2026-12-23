import {registerPlugin} from '@capacitor/core';
import type {AtlasWakeWordNativePlugin} from './atlasWakeWord';
import type {ActivationPlugin} from './activation';
// A single lazy-module-safe Capacitor proxy for both voice feature surfaces.
export const wakeWordNative=registerPlugin<AtlasWakeWordNativePlugin & ActivationPlugin>('AtlasWakeWord');
